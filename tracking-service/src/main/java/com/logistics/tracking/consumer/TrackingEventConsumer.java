package com.logistics.tracking.consumer;

import com.logistics.tracking.dto.ShipmentCreatedEvent;
import com.logistics.tracking.model.TrackingShipment;
import com.logistics.tracking.repository.TrackingShipmentRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@Slf4j
public class TrackingEventConsumer {

    private final TrackingShipmentRepository trackingShipmentRepository;

    @KafkaListener(topics = "shipment.created", groupId = "tracking-group")
    public void consumeShipmentCreated(ShipmentCreatedEvent event) {
        log.info("Received shipment.created event for tracking ID: {}", event.getShipmentId());

        if (trackingShipmentRepository.existsById(event.getShipmentId())) {
            log.warn("Tracking record already exists for ID: {}. Skipping insertion.", event.getShipmentId());
            return;
        }

        TrackingShipment tracking = TrackingShipment.builder()
                .shipmentId(event.getShipmentId())
                .currentStatus(event.getStatus() != null ? event.getStatus() : "CREATED")
                .build();

        trackingShipmentRepository.save(tracking);
        log.info("Successfully synchronized tracking state for ID: {} as 'CREATED'.", event.getShipmentId());
    }
}
