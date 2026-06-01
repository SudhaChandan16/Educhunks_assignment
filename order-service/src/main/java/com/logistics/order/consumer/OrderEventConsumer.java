package com.logistics.order.consumer;

import com.logistics.order.dto.ShipmentStatusUpdatedEvent;
import com.logistics.order.model.Shipment;
import com.logistics.order.repository.ShipmentRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@Slf4j
public class OrderEventConsumer {

    private final ShipmentRepository shipmentRepository;

    @KafkaListener(topics = "shipment.status.updated", groupId = "order-group")
    public void consumeStatusUpdated(ShipmentStatusUpdatedEvent event) {
        log.info("Received shipment.status.updated event for ID: {}. New Status: {}", 
                event.getShipmentId(), event.getNewStatus());

        shipmentRepository.findById(event.getShipmentId()).ifPresentOrElse(
                shipment -> {
                    shipment.setCurrentStatus(event.getNewStatus());
                    shipmentRepository.save(shipment);
                    log.info("Updated status of Shipment {} in Order DB to '{}'.", 
                            event.getShipmentId(), event.getNewStatus());
                },
                () -> log.error("Shipment ID {} not found in Order database to sync state!", event.getShipmentId())
        );
    }
}
