# Codebase overview

- The backend uses Spring Boot, Spring Security, Spring Data JPA, and parameterized SQL through JdbcTemplate. Flyway manages schema changes, and Hibernate validates mappings on startup.
- The Next.js frontend is organized by feature. Workspace routes share authentication, feedback filters and scope selection. Guest QR menus and checkout use the same-origin API proxy.
- Account confirmation, password recovery, and role-based routing are documented in [Deployment](deployment.md).
- Restaurant capacity, table visits, waiter assignment, and order execution are documented in [Ordering and service](week6-ordering.md).
- The [verification checklist](verification.md) records what the automated suites cover and what to verify in a hosted environment.
