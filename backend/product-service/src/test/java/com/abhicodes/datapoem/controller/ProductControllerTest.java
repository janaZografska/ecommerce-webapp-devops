package com.abhicodes.datapoem.controller;
import com.abhicodes.datapoem.TestController;
import com.abhicodes.datapoem.entity.Product;
import com.abhicodes.datapoem.exception.ProductNotFoundException;
import com.abhicodes.datapoem.service.ProductService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import java.util.Collections;
class ProductControllerTest {
 private ProductService service;
 private MockMvc mvc;
 @BeforeEach void setup() {
  service = mock(ProductService.class);
  ProductController controller = new ProductController();
  org.springframework.test.util.ReflectionTestUtils.setField(controller, "prodService", service);
  mvc = MockMvcBuilders.standaloneSetup(controller, new TestController()).setControllerAdvice(new ProductNotFoundAdvice()).build();
 }
 @Test void listAndVersion() throws Exception {
  when(service.displayAllProducts()).thenReturn(Collections.singletonList(new Product(1L,"Book",12,"Description","2026",3,"Brand")));
  mvc.perform(get("/api/products")).andExpect(status().isOk()).andExpect(header().string("X-App-Version","v2")).andExpect(jsonPath("$[0].productName").value("Book"));
 }
 @Test void emptyList() throws Exception {
  when(service.displayAllProducts()).thenReturn(Collections.emptyList());
  mvc.perform(get("/api/products")).andExpect(status().isOk()).andExpect(content().json("[]"));
 }
 @Test void detailAndLegacyRoute() throws Exception {
  when(service.listProduct(1L)).thenReturn(new Product(1L,"Book",12,"Description","2026",3,"Brand"));
  mvc.perform(get("/api/products/1")).andExpect(status().isOk()).andExpect(jsonPath("$.productId").value(1)).andExpect(header().string("X-App-Version","v2"));
  mvc.perform(post("/api/1")).andExpect(status().isOk()).andExpect(jsonPath("$.productId").value(1));
 }
 @Test void missingAndInvalidId() throws Exception {
  when(service.listProduct(99L)).thenThrow(new ProductNotFoundException(99L));
  mvc.perform(get("/api/products/99")).andExpect(status().isNotFound());
  mvc.perform(post("/api/99")).andExpect(status().isNotFound());
  mvc.perform(get("/api/products/invalid")).andExpect(status().isBadRequest());
 }
 @Test void diagnostic() throws Exception { mvc.perform(get("/test/")).andExpect(status().isOk()).andExpect(content().string("200")); }
}
