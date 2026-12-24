package com.fogsworn;

import com.fogsworn.lobby.Store;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.scheduling.annotation.EnableScheduling;

import java.nio.file.Path;

@SpringBootApplication
@EnableScheduling
public class FogswornApplication {
    public static void main(String[] args) {
        SpringApplication.run(FogswornApplication.class, args);
    }

    /** "none" turns saving off; otherwise rooms are kept as event logs in this folder. */
    @Bean
    Store store(@Value("${fogsworn.data-dir}") String dataDir) {
        return dataDir.equalsIgnoreCase("none") ? Store.NONE : new Store.FileStore(Path.of(dataDir));
    }
}
