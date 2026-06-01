package com.logistics.tracking.config;

import org.apache.kafka.clients.admin.NewTopic;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.config.TopicBuilder;

@Configuration
public class KafkaProducerConfig {

    @Bean
    public NewTopic statusUpdatedTopic() {
        return TopicBuilder.name("shipment.status.updated")
                .partitions(3)
                .replicas(1)
                .build();
    }
}
