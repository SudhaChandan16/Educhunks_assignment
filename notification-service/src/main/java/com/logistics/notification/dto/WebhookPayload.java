package com.logistics.notification.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class WebhookPayload {
    private String event;
    private String shipmentId;
    private String oldStatus;
    private String newStatus;
    private LocalDateTime timestamp;
}
