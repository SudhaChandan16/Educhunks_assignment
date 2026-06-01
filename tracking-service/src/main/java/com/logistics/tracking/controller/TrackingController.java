package com.logistics.tracking.controller;

import com.logistics.common.exception.ResourceNotFoundException;
import com.logistics.tracking.dto.ShipmentStatusUpdatedEvent;
import com.logistics.tracking.dto.StatusUpdateRequest;
import com.logistics.tracking.model.StatusHistory;
import com.logistics.tracking.model.TrackingShipment;
import com.logistics.tracking.repository.StatusHistoryRepository;
import com.logistics.tracking.repository.TrackingShipmentRepository;
import com.logistics.tracking.service.FsmService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;

@RestController
@RequestMapping("/api/tracking")
@RequiredArgsConstructor
@Slf4j
public class TrackingController {

    private final TrackingShipmentRepository shipmentRepository;
    private final StatusHistoryRepository historyRepository;
    private final FsmService fsmService;
    private final KafkaTemplate<String, ShipmentStatusUpdatedEvent> kafkaTemplate;

    private static final String TOPIC = "shipment.status.updated";

    @PutMapping("/{shipmentId}/status")
    public ResponseEntity<?> updateStatus(@PathVariable String shipmentId, @RequestBody StatusUpdateRequest request) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        String changedBy = auth.getName(); // Extracts driver or admin email from JWT

        TrackingShipment shipment = shipmentRepository.findById(shipmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Shipment not found in tracking registry: " + shipmentId));

        String oldStatus = shipment.getCurrentStatus();
        String newStatus = request.getStatus().toUpperCase();

        // Enforce State Machine validation
        fsmService.validateTransition(oldStatus, newStatus);

        // Update local status
        shipment.setCurrentStatus(newStatus);
        shipmentRepository.save(shipment);

        // Log transition history
        StatusHistory history = StatusHistory.builder()
                .shipmentId(shipmentId)
                .oldStatus(oldStatus)
                .newStatus(newStatus)
                .changedBy(changedBy)
                .build();
        historyRepository.save(history);

        log.info("Shipment {} status updated: {} -> {} by {}", shipmentId, oldStatus, newStatus, changedBy);

        // Publish event to Kafka
        ShipmentStatusUpdatedEvent event = ShipmentStatusUpdatedEvent.builder()
                .shipmentId(shipmentId)
                .oldStatus(oldStatus)
                .newStatus(newStatus)
                .changedBy(changedBy)
                .timestamp(LocalDateTime.now())
                .build();

        kafkaTemplate.send(TOPIC, shipmentId, event);
        log.info("Published shipment.status.updated Kafka event for ID: {}", shipmentId);

        return ResponseEntity.ok(shipment);
    }

    @GetMapping("/{shipmentId}/history")
    public ResponseEntity<List<StatusHistory>> getHistory(@PathVariable String shipmentId) {
        if (!shipmentRepository.existsById(shipmentId)) {
            throw new ResourceNotFoundException("Shipment not found: " + shipmentId);
        }
        return ResponseEntity.ok(historyRepository.findByShipmentIdOrderByChangedAtAsc(shipmentId));
    }

    @GetMapping("/{shipmentId}/current")
    public ResponseEntity<TrackingShipment> getCurrentStatus(@PathVariable String shipmentId) {
        TrackingShipment shipment = shipmentRepository.findById(shipmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Shipment not found: " + shipmentId));
        return ResponseEntity.ok(shipment);
    }
}
