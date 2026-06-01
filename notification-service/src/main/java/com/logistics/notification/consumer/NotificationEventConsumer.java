package com.logistics.notification.consumer;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.logistics.notification.dto.ShipmentCreatedEvent;
import com.logistics.notification.dto.ShipmentStatusUpdatedEvent;
import com.logistics.notification.dto.WebhookPayload;
import com.logistics.notification.model.NotificationShipment;
import com.logistics.notification.model.SellerWebhook;
import com.logistics.notification.model.WebhookLog;
import com.logistics.notification.repository.NotificationShipmentRepository;
import com.logistics.notification.repository.SellerWebhookRepository;
import com.logistics.notification.repository.WebhookLogRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.RestTemplate;

import java.util.List;

@Component
@RequiredArgsConstructor
@Slf4j
public class NotificationEventConsumer {

    private final NotificationShipmentRepository shipmentRepository;
    private final SellerWebhookRepository sellerWebhookRepository;
    private final WebhookLogRepository webhookLogRepository;
    private final RestTemplate restTemplate = new RestTemplate();
    private final ObjectMapper objectMapper = new ObjectMapper();

    @KafkaListener(topics = "shipment.created", groupId = "notification-group")
    public void consumeShipmentCreated(ShipmentCreatedEvent event) {
        log.info("Notification Service: Received shipment.created event for ID: {}", event.getShipmentId());

        // Cache contact details locally
        NotificationShipment notificationShipment = NotificationShipment.builder()
                .shipmentId(event.getShipmentId())
                .sellerId(event.getSellerId())
                .buyerEmail(event.getBuyerEmail())
                .build();
        shipmentRepository.save(notificationShipment);

        // Send mock email
        log.info("[MOCK EMAIL SENT] To: {} | Subject: Shipment Created | Body: Dear customer, your shipment with Tracking ID {} has been created successfully and is awaiting pickup.", 
                event.getBuyerEmail(), event.getShipmentId());
    }

    @KafkaListener(topics = "shipment.status.updated", groupId = "notification-group")
    public void consumeStatusUpdated(ShipmentStatusUpdatedEvent event) {
        log.info("Notification Service: Received shipment.status.updated event for ID: {} -> {}", 
                event.getShipmentId(), event.getNewStatus());

        // Retrieve cached contact details
        shipmentRepository.findById(event.getShipmentId()).ifPresentOrElse(
                shipment -> {
                    // Send mock email update
                    log.info("[MOCK EMAIL SENT] To: {} | Subject: Shipment Status Update | Body: Dear customer, your shipment {} has transitioned from {} to {}.", 
                            shipment.getBuyerEmail(), event.getShipmentId(), event.getOldStatus(), event.getNewStatus());

                    // Fire outbound Webhooks to Seller
                    fireWebhooks(shipment.getSellerId(), event);
                },
                () -> log.error("Notification Service error: Shipment ID {} details not found in cache. Cannot send email or webhook updates!", event.getShipmentId())
        );
    }

    private void fireWebhooks(String sellerId, ShipmentStatusUpdatedEvent event) {
        List<SellerWebhook> webhooks = sellerWebhookRepository.findBySellerIdAndActiveTrue(sellerId);
        
        if (webhooks.isEmpty()) {
            log.info("No active webhooks registered for Seller: {}", sellerId);
            return;
        }

        WebhookPayload payload = WebhookPayload.builder()
                .event("shipment.status.updated")
                .shipmentId(event.getShipmentId())
                .oldStatus(event.getOldStatus())
                .newStatus(event.getNewStatus())
                .timestamp(event.getTimestamp())
                .build();

        String jsonPayload;
        try {
            jsonPayload = objectMapper.writeValueAsString(payload);
        } catch (JsonProcessingException e) {
            jsonPayload = "{\"error\":\"Serialization failed\"}";
        }

        for (SellerWebhook webhook : webhooks) {
            log.info("Attempting to dispatch Webhook to URL: {} for shipment: {}", webhook.getWebhookUrl(), event.getShipmentId());

            WebhookLog webhookLog = WebhookLog.builder()
                    .shipmentId(event.getShipmentId())
                    .webhookUrl(webhook.getWebhookUrl())
                    .payload(jsonPayload)
                    .attemptCount(1)
                    .build();

            try {
                ResponseEntity<String> response = restTemplate.postForEntity(webhook.getWebhookUrl(), payload, String.class);
                webhookLog.setResponseStatus(response.getStatusCode().value());
                webhookLog.setDelivered(response.getStatusCode().is2xxSuccessful());
                log.info("Webhook successfully delivered to {}. Status: {}", webhook.getWebhookUrl(), response.getStatusCode().value());
            } catch (HttpStatusCodeException e) {
                webhookLog.setResponseStatus(e.getRawStatusCode());
                webhookLog.setDelivered(false);
                log.error("Webhook delivery returned error status {} from URL: {}", e.getRawStatusCode(), webhook.getWebhookUrl());
            } catch (Exception e) {
                webhookLog.setResponseStatus(500);
                webhookLog.setDelivered(false);
                log.error("Failed to connect or dispatch webhook to URL: {}. Error: {}", webhook.getWebhookUrl(), e.getMessage());
            }

            webhookLogRepository.save(webhookLog);
        }
    }
}
