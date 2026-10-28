package com.abhicodes.datapoem.controller;

import com.abhicodes.datapoem.entity.Product;
import com.abhicodes.datapoem.service.ProductService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.ResponseEntity;

import java.util.List;

@RestController
@CrossOrigin(origins = "*")
@RequestMapping("/api")
public class ProductController {
    @Autowired
    private ProductService prodService;

    @GetMapping("/products")
    public ResponseEntity<List<Product>> displayAll() {
        return ResponseEntity.ok()
                .header("X-App-Version", "v2")
                .body(prodService.displayAllProducts());
    }

    @PostMapping("/{id}")
    public Product listProduct(@PathVariable long id){
        return prodService.listProduct(id);
    }

    @GetMapping("/products/{id}")
    public ResponseEntity<Product> getProduct(@PathVariable long id) {
        return ResponseEntity.ok().header("X-App-Version", "v2")
                .body(prodService.listProduct(id));
    }
}
