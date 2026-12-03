# Campus Device Loan System — Web Application (`campus-loan-web`)

**Module:** CIS3039-N Cloud Native DevOps  
**Student:** Nelson Zarate (`g6561495`)  
**C4 Container:** Web App (Single Page Application)

## Overview
This repository contains the client-side Single Page Application (SPA) for the **Campus Device Loan System**. It provides role-based user interfaces for visitors, students, and campus staff:
- **Public Catalogue (Visitors):** Browse available device brands, types, and models without authentication.
- **Student Portal (`student` role):** View live stock availability, book devices with automatic 2-day due-back calculation, handle optimistic concurrency conflicts (`409 Conflict`), and join waitlists for out-of-stock models.
- **Staff Dashboard (`staff` role):** Log device pick-ups and returns to update live inventory and trigger transactional notifications.

## Tech Stack
- **Framework:** Vue 3 + TypeScript + Vite
- **Authentication:** Auth0 (`@auth0/auth0-vue`) with OIDC/OAuth2 and custom RBAC role claims
- **Hosting:** Azure Static Web Apps (Serverless)
- **CI/CD:** GitHub Actions

## Local Development Setup

### Prerequisites
- Node.js (v20 LTS or higher)
- npm

### Installation & Running
1. Clone the repository:
   ```bash
   git clone [https://github.com/NelsonZarate/campus-loan-web.git](https://github.com/NelsonZarate/campus-loan-web.git)
   cd campus-loan-web
