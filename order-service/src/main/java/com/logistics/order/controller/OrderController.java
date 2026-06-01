package com.logistics.order.controller;

import com.logistics.common.exception.ResourceNotFoundException;
import com.logistics.order.dto.ShipmentCreateRequest;
import com.logistics.order.dto.ShipmentCreatedEvent;
import com.logistics.order.model.DeliveryPartner;
import com.logistics.order.model.Shipment;
import com.logistics.order.repository.DeliveryPartnerRepository;
import com.logistics.order.repository.ShipmentRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/orders")
@RequiredArgsConstructor
@Slf4j
public class OrderController {

    private final ShipmentRepository shipmentRepository;
    private final DeliveryPartnerRepository partnerRepository;
    private final KafkaTemplate<String, ShipmentCreatedEvent> kafkaTemplate;

    private static final String TOPIC = "shipment.created";
    private static final SecureRandom random = new SecureRandom();

    @PostMapping("/shipments")
    public ResponseEntity<Shipment> createShipment(@RequestBody ShipmentCreateRequest request) {
        // Extract Seller ID (email) from JWT Authentication context
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        String sellerId = auth.getName();

        // Generate a clean tracking number (e.g. TRK123456789)
        String trackingId = "TRK" + (100_000_000 + random.nextInt(900_000_000));

        Shipment shipment = Shipment.builder()
                .id(trackingId)
                .sellerId(sellerId)
                .buyerEmail(request.getBuyerEmail())
                .weight(request.getWeight())
                .destinationAddress(request.getDestinationAddress())
                .currentStatus("CREATED")
                .build();

        Shipment savedShipment = shipmentRepository.save(shipment);
        log.info("Shipment created successfully: {}", trackingId);

        // Publish event to Kafka
        ShipmentCreatedEvent event = ShipmentCreatedEvent.builder()
                .shipmentId(savedShipment.getId())
                .sellerId(savedShipment.getSellerId())
                .buyerEmail(savedShipment.getBuyerEmail())
                .weight(savedShipment.getWeight())
                .destinationAddress(savedShipment.getDestinationAddress())
                .status(savedShipment.getCurrentStatus())
                .timestamp(LocalDateTime.now())
                .build();

        kafkaTemplate.send(TOPIC, savedShipment.getId(), event);
        log.info("Published shipment.created Kafka event for ID: {}", trackingId);

        return ResponseEntity.status(HttpStatus.CREATED).body(savedShipment);
    }

    @PostMapping("/shipments/{id}/assign")
    public ResponseEntity<?> assignPartner(@PathVariable String id, @RequestParam Long partnerId) {
        Shipment shipment = shipmentRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Shipment not found with tracking ID: " + id));

        DeliveryPartner partner = partnerRepository.findById(partnerId)
                .orElseThrow(() -> new ResourceNotFoundException("Delivery partner not found with ID: " + partnerId));

        if (!partner.isActive()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Selected partner is inactive."));
        }

        shipment.setDeliveryPartnerId(partner.getId());
        Shipment updatedShipment = shipmentRepository.save(shipment);

        log.info("Delivery partner {} assigned to Shipment: {}", partner.getName(), id);
        return ResponseEntity.ok(updatedShipment);
    }

    @GetMapping("/shipments/{id}")
    public ResponseEntity<Shipment> getShipment(@PathVariable String id) {
        Shipment shipment = shipmentRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Shipment not found with tracking ID: " + id));
        return ResponseEntity.ok(shipment);
    }

    @GetMapping("/shipments")
    public ResponseEntity<List<Shipment>> listShipments() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        String userEmail = auth.getName();
        boolean isAdmin = auth.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals("ROLE_ADMIN"));

        if (isAdmin) {
            return ResponseEntity.ok(shipmentRepository.findAll());
        } else {
            // Seller sees their own shipments
            return ResponseEntity.ok(shipmentRepository.findBySellerId(userEmail));
        }
    }

    // Bean to seed mock delivery partners at startup
    @Bean
    public CommandLineRunner seedPartners(DeliveryPartnerRepository repository) {
        return args -> {
            if (repository.count() == 0) {
                repository.save(new DeliveryPartner(null, "Ramesh Kumar", "+919876543210", true));
                repository.save(new DeliveryPartner(null, "Suresh Singh", "+919876543211", true));
                repository.save(new DeliveryPartner(null, "Anjali Sharma", "+919876543212", true));
                log.info("Mock delivery partners seeded successfully.");
            }
        };
    }
}
