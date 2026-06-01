package com.logistics.notification.dto;

import lombok.Data;

@Data
public class WebhookRegistrationRequest {
    private String webhookUrl;
}
