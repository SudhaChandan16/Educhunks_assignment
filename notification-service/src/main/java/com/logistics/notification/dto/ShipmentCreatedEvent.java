package com.logistics.notification.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ShipmentCreatedEvent {
    private String shipmentId;
    private String sellerId;
    private String buyerEmail;
    private BigDecimal weight;
    private String destinationAddress;
    private String status;
    private LocalDateTime timestamp;
}
