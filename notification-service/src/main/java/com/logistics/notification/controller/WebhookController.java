package com.logistics.notification.controller;

import com.logistics.notification.dto.WebhookRegistrationRequest;
import com.logistics.notification.model.SellerWebhook;
import com.logistics.notification.model.WebhookLog;
import com.logistics.notification.repository.SellerWebhookRepository;
import com.logistics.notification.repository.WebhookLogRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/notifications/webhooks")
@RequiredArgsConstructor
@Slf4j
public class WebhookController {

    private final SellerWebhookRepository webhookRepository;
    private final WebhookLogRepository logRepository;

    @PostMapping
    public ResponseEntity<SellerWebhook> registerWebhook(@RequestBody WebhookRegistrationRequest request) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        String sellerId = auth.getName(); // Seller email from JWT

        SellerWebhook webhook = SellerWebhook.builder()
                .sellerId(sellerId)
                .webhookUrl(request.getWebhookUrl())
                .active(true)
                .build();

        SellerWebhook savedWebhook = webhookRepository.save(webhook);
        log.info("Registered new webhook for Seller {}: {}", sellerId, request.getWebhookUrl());

        return ResponseEntity.status(HttpStatus.CREATED).body(savedWebhook);
    }

    @GetMapping
    public ResponseEntity<List<SellerWebhook>> getWebhooks() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        String sellerId = auth.getName();

        return ResponseEntity.ok(webhookRepository.findBySellerIdAndActiveTrue(sellerId));
    }

    @GetMapping("/logs/{shipmentId}")
    public ResponseEntity<List<WebhookLog>> getLogs(@PathVariable String shipmentId) {
        return ResponseEntity.ok(logRepository.findByShipmentId(shipmentId));
    }

    @PostMapping("/test-receiver")
    public ResponseEntity<Map<String, Object>> receiveWebhook(@RequestBody Map<String, Object> payload) {
        log.info("[OUTBOUND WEBHOOK RECEIVED SUCCESSFULLY] Body: {}", payload);
        return ResponseEntity.ok(Map.of("status", "received"));
    }
}
