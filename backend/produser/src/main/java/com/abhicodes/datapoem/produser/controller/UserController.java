package com.abhicodes.datapoem.produser.controller;

import com.abhicodes.datapoem.produser.entity.Cart;
import com.abhicodes.datapoem.produser.entity.User;
import com.abhicodes.datapoem.produser.exception.ResourceNotFoundException;
import com.abhicodes.datapoem.produser.payloads.ApiResponse;
import com.abhicodes.datapoem.produser.payloads.UserProfile;
import com.abhicodes.datapoem.produser.payloads.UserSummary;
import com.abhicodes.datapoem.produser.repository.CartRepository;
import com.abhicodes.datapoem.produser.repository.UserRepository;
import com.abhicodes.datapoem.produser.security.CurrentUser;
import com.abhicodes.datapoem.produser.security.UserPrincipal;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;


@RestController
@CrossOrigin(origins = "*")
@RequestMapping("/api")
public class UserController {
    @Autowired
    private UserRepository userRepository;

    @Autowired
    private CartRepository cartRepository;

    @GetMapping("/user/me")
    @PreAuthorize("hasRole('USER')")
    public UserSummary getCurrentUser(@CurrentUser UserPrincipal currentUser) {
        UserSummary userSummary = new UserSummary(currentUser.getId(), currentUser.getUsername(), currentUser.getName());
        return userSummary;
    }

    @GetMapping("/users/{username}")
    public UserProfile getUserProfile(@PathVariable(value = "username") String username) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException("User", "username", username));
        Cart cart = user.getCart();

        UserProfile userProfile = new UserProfile(user.getId(), user.getUsername(), user.getName(), cart == null ? 0L : cart.getWallet_balance());

        return userProfile;
    }

    @PostMapping("/users/{username}/addMoney")
    @PreAuthorize("#username == authentication.name")
    public ResponseEntity<?> addMoney(@PathVariable("username") String username, @RequestBody String amount) {
        long increment;
        try {
            String value = amount.trim();
            if (value.length() >= 2 && value.startsWith("\"") && value.endsWith("\"")) value = value.substring(1, value.length() - 1);
            increment = Long.parseLong(value);
            if (increment <= 0) throw new NumberFormatException();
        } catch (NumberFormatException ex) {
            return ResponseEntity.badRequest().body(new ApiResponse(false, "Amount must be a positive whole number."));
        }
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException("User", "username", username));
        Cart cart = user.getCart();
        if (cart == null) return ResponseEntity.status(409).body(new ApiResponse(false, "Wallet is unavailable."));
        try {
            cart.setWallet_balance(Math.addExact(cart.getWallet_balance(), increment));
        } catch (ArithmeticException ex) {
            return ResponseEntity.badRequest().body(new ApiResponse(false, "Amount exceeds wallet limit."));
        }
        cartRepository.save(cart);
        return ResponseEntity.ok(new ApiResponse(true, "Amount added"));
    }

    @GetMapping("/user/checkUsernameAvailability")
    public java.util.Map<String, Boolean> checkUsername(@RequestParam String username) {
        if (username.trim().isEmpty()) throw new com.abhicodes.datapoem.produser.exception.BadRequestException("Username is required");
        return java.util.Collections.singletonMap("available", !userRepository.existsByUsername(username));
    }

    @GetMapping("/user/checkEmailAvailability")
    public java.util.Map<String, Boolean> checkEmail(@RequestParam String email) {
        if (email.trim().isEmpty()) throw new com.abhicodes.datapoem.produser.exception.BadRequestException("Email is required");
        return java.util.Collections.singletonMap("available", !userRepository.existsByEmail(email));
    }
}
