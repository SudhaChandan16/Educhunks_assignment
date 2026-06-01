package com.logistics.order.dto;

import lombok.Data;
import java.math.BigDecimal;

@Data
public class ShipmentCreateRequest {
    private String buyerEmail;
    private BigDecimal weight;
    private String destinationAddress;
}
