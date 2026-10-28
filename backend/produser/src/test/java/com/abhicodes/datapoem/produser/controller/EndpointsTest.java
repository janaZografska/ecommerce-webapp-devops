package com.abhicodes.datapoem.produser.controller;
import com.abhicodes.datapoem.produser.config.SecurityConfig;
import com.abhicodes.datapoem.produser.entity.*;
import com.abhicodes.datapoem.produser.repository.*;
import com.abhicodes.datapoem.produser.security.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.mock.mockito.SpyBean;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.mockito.Mockito.*;
import java.util.*;
@WebMvcTest(controllers = {AuthController.class, UserController.class}, properties = "app.jwtSecret=ZGVtb25zdHJhdGlvbi10ZXN0LWtleS1vbmx5LWRlbW9uc3RyYXRpb24tdGVzdC1rZXktb25seS1kZW1vLWtleQ==")
@Import({SecurityConfig.class, JwtAuthenticationEntryPoint.class, JwtTokenProvider.class})
class EndpointsTest {
 @Autowired MockMvc mvc;
 @MockBean UserRepository users;
 @MockBean CartRepository carts;
 @MockBean RoleRepository roles;
 @SpyBean JwtTokenProvider tokens;
 @MockBean CustomUserDetailsService details;
 private UserPrincipal principal() { return new UserPrincipal(1L,"Alice","alice","alice@example.test","unused",Collections.singletonList(new SimpleGrantedAuthority("ROLE_USER"))); }
 private User account(long balance) {
  User u = new User("Alice","alice","alice@example.test","unused"); u.setId(1L);
  u.setCart(new Cart(0L,0L,"NA",0,balance));
  when(users.findByUsername("alice")).thenReturn(Optional.of(u)); return u;
 }
 @Test void availability() throws Exception {
  mvc.perform(get("/api/user/checkUsernameAvailability").param("username","alice")).andExpect(status().isOk()).andExpect(jsonPath("$.available").value(true));
  when(users.existsByEmail("alice@example.test")).thenReturn(true);
  mvc.perform(get("/api/user/checkEmailAvailability").param("email","alice@example.test")).andExpect(status().isOk()).andExpect(jsonPath("$.available").value(false));
  mvc.perform(get("/api/user/checkUsernameAvailability")).andExpect(status().isBadRequest());
  mvc.perform(get("/api/user/checkEmailAvailability").param("email"," ")).andExpect(status().isBadRequest());
 }
 @Test void currentUserAndAuthentication() throws Exception {
  mvc.perform(get("/api/user/me")).andExpect(status().isUnauthorized());
  mvc.perform(get("/api/user/me").header("Authorization", "Bearer invalid-token")).andExpect(status().isUnauthorized());
  mvc.perform(get("/api/user/me").with(user(principal()))).andExpect(status().isOk()).andExpect(jsonPath("$.username").value("alice")).andExpect(jsonPath("$.password").doesNotExist());
  mvc.perform(get("/api/user/me").with(user("admin").roles("ADMIN"))).andExpect(status().isForbidden());
 }
 @Test void profiles() throws Exception {
  account(0);
  mvc.perform(get("/api/users/alice")).andExpect(status().isOk()).andExpect(jsonPath("$.wallet_balance").value(0));
  mvc.perform(get("/api/users/missing")).andExpect(status().isNotFound());
 }
 @Test void walletFromZeroAndExistingBalance() throws Exception {
  User u = account(0);
  mvc.perform(post("/api/users/alice/addMoney").with(user(principal())).contentType("application/json").content("\"10\"")).andExpect(status().isOk()).andExpect(jsonPath("$.success").value(true));
  org.junit.jupiter.api.Assertions.assertEquals(10,u.getCart().getWallet_balance());
  mvc.perform(post("/api/users/alice/addMoney").with(user(principal())).contentType("application/json").content("5")).andExpect(status().isOk());
  org.junit.jupiter.api.Assertions.assertEquals(15,u.getCart().getWallet_balance());
 }
 @Test void walletRejectsInvalidAndOtherUsers() throws Exception {
  for (String amount : Arrays.asList("0","-1","oops","1.5")) mvc.perform(post("/api/users/alice/addMoney").with(user(principal())).contentType("application/json").content(amount)).andExpect(status().isBadRequest());
  mvc.perform(post("/api/users/bob/addMoney").with(user(principal())).contentType("application/json").content("5")).andExpect(status().isForbidden());
  mvc.perform(post("/api/users/alice/addMoney").contentType("application/json").content("5")).andExpect(status().isUnauthorized());
  verifyNoInteractions(carts);
 }
 @Test void walletMissingAndOverflow() throws Exception {
  mvc.perform(post("/api/users/alice/addMoney").with(user(principal())).contentType("application/json").content("5")).andExpect(status().isNotFound());
  account(Long.MAX_VALUE);
  mvc.perform(post("/api/users/alice/addMoney").with(user(principal())).contentType("application/json").content("1")).andExpect(status().isBadRequest());
  verifyNoInteractions(carts);
 }
 @Test void signup() throws Exception {
  when(roles.findByName(RoleName.ROLE_USER)).thenReturn(Optional.of(new Role(1L,RoleName.ROLE_USER)));
  when(carts.save(any(Cart.class))).thenAnswer(i -> i.getArgument(0));
  when(users.save(any(User.class))).thenAnswer(i -> i.getArgument(0));
  mvc.perform(post("/api/auth/signup").contentType("application/json").content("{\"name\":\"Alice\",\"username\":\"alice\",\"email\":\"alice@example.test\",\"password\":\"sample123\"}"))
   .andExpect(status().isCreated()).andExpect(header().string("Location","http://localhost/api/users/alice")).andExpect(jsonPath("$.success").value(true));
  verify(users).save(argThat(u -> !u.getPassword().equals("sample123") && u.getCart()!=null));
 }
 @Test void duplicateAndInvalidSignup() throws Exception {
  when(users.existsByUsername("alice")).thenReturn(true);
  mvc.perform(post("/api/auth/signup").contentType("application/json").content("{\"name\":\"Alice\",\"username\":\"alice\",\"email\":\"alice@example.test\",\"password\":\"sample123\"}")).andExpect(status().isBadRequest());
  mvc.perform(post("/api/auth/signup").contentType("application/json").content("{}")).andExpect(status().isBadRequest());
  verifyNoInteractions(carts);
 }
 @Test void signin() throws Exception {
  UserPrincipal p = new UserPrincipal(1L,"Alice","alice","alice@example.test",new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder().encode("sample123"),principal().getAuthorities());
  when(details.loadUserByUsername("alice")).thenReturn(p);
  doReturn("test-token").when(tokens).generateToken(any());
  mvc.perform(post("/api/auth/signin").contentType("application/json").content("{\"usernameOrEmail\":\"alice\",\"password\":\"sample123\"}"))
   .andExpect(status().isOk()).andExpect(jsonPath("$.accessToken").value("test-token"));
  mvc.perform(post("/api/auth/signin").contentType("application/json").content("{\"usernameOrEmail\":\"alice\",\"password\":\"wrong\"}")).andExpect(status().isUnauthorized());
  mvc.perform(post("/api/auth/signin").contentType("application/json").content("{}")).andExpect(status().isBadRequest());
 }
 @Test void issuedJwtAuthenticatesRequestsAndEnforcesWalletOwnership() throws Exception {
  UserPrincipal p = new UserPrincipal(1L,"Alice","alice","alice@example.test",
    new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder().encode("sample123"), principal().getAuthorities());
  when(details.loadUserByUsername("alice")).thenReturn(p);
  when(details.loadUserById(1L)).thenReturn(p);
  account(0);
  String response = mvc.perform(post("/api/auth/signin").contentType("application/json")
    .content("{\"usernameOrEmail\":\"alice\",\"password\":\"sample123\"}"))
    .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
  String token = new com.fasterxml.jackson.databind.ObjectMapper().readTree(response).get("accessToken").asText();
  mvc.perform(get("/api/user/me").header("Authorization", "Bearer " + token))
    .andExpect(status().isOk()).andExpect(jsonPath("$.username").value("alice"));
  mvc.perform(post("/api/users/alice/addMoney").header("Authorization", "Bearer " + token)
    .contentType("application/json").content("10")).andExpect(status().isOk());
  mvc.perform(post("/api/users/bob/addMoney").header("Authorization", "Bearer " + token)
    .contentType("application/json").content("10")).andExpect(status().isForbidden());
  mvc.perform(get("/api/user/me").header("Authorization", "Bearer " + token + "invalid"))
    .andExpect(status().isUnauthorized());
 }
}
