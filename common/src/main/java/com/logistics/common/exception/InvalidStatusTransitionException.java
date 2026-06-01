package com.logistics.common.exception;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ResponseStatus;

@ResponseStatus(HttpStatus.BAD_REQUEST)
public class InvalidStatusTransitionException extends RuntimeException {
    public InvalidStatusTransitionException(String oldStatus, String newStatus) {
        super(String.format("Invalid shipment status transition from '%s' to '%s'", oldStatus, newStatus));
    }

    public InvalidStatusTransitionException(String message) {
        super(message);
    }
}
