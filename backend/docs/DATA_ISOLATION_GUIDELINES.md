# NutriLens AI — Multi-User Data Isolation Architecture Guidelines

## Core Principles

NutriLens AI is designed as a deployable multi-tenant web application. To guarantee absolute privacy and security for all user data, every feature must adhere to the following architectural rules:

---

### 1. Mandatory Owner Reference on All Domain Entities
Every user-generated or personalized collection (e.g., `NutritionProfile`, `MealPlan`, `MealLog`, `MealAlarm`, `CoachMessage`, `NutritionInsight`) **must** include an indexed reference to the owning user:

```javascript
user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    index: true
}
```

---

### 2. Verified JWT as the Sole Source of Identity
* The user identity must **always** be derived on the server from the verified JWT token (`req.userId` attached by `authMiddleware.js`).
* **Never** accept or trust a `userId` supplied in `req.body`, `req.query`, or `req.params` to perform read or write operations.

---

### 3. Strict Query Scoping
All database reads, updates, and deletions must include `{ user: req.userId }` in the query filter.

**Correct:**
```javascript
const userMeals = await MealLog.find({ user: req.userId, date: targetDate });
```

**Incorrect (Vulnerable to IDOR / cross-tenant leakage):**
```javascript
const meal = await MealLog.findById(req.params.id); // Missing user ownership check!
```

---

### 4. Zero Cross-User Exposure
* No endpoint shall return lists of other users' nutrition profiles, meal photos, or AI coaching history.
* Aggregations, statistics, and 7/14/30-day insight calculations must strictly filter by the authenticated user's ID before performing pipeline transformations.
