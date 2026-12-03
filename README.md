<div align="center">

<img src="docs/nourishnet-banner.svg" alt="NourishNet — Good food. Better tomorrow." width="100%" />

### Connecting surplus food with the communities that need it.

<p>
  <img src="https://img.shields.io/badge/Project-NourishNet-315f3e?style=for-the-badge" alt="Project NourishNet" />
  <img src="https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=next.js" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/TypeScript-Ready-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Database-Neon-00E599?style=for-the-badge&logo=postgresql&logoColor=111111" alt="Neon PostgreSQL" />
</p>

**NourishNet** is a community-focused food redistribution platform designed to help food donors, recipients, and volunteers coordinate food donations and deliveries.

</div>

---

## 🌱 About NourishNet

Good food should reach people, not landfills. NourishNet brings food donors, recipient organisations, and volunteers into one coordinated platform. It helps users publish food availability, respond to community needs, arrange collection and delivery, and verify handoffs.

The goal is simple: **make food redistribution easier to coordinate, easier to track, and more dependable for everyone involved.**

## ✨ What the platform brings together

| Workspace | What users can do |
|---|---|
| **Food donors** | Create food donations, review community requests, manage offers and commitments, and verify pickup handoffs. |
| **Food recipients** | Discover available food, respond to offers, manage requests and track incoming deliveries. |
| **Volunteers** | Review delivery opportunities, reserve assignments, manage journeys, and complete pickup/delivery handoffs. |
| **Administrators** | Access the platform administration workspace and activity overview. |

### Core capabilities

- **Donation coordination** — publish surplus food and manage recipient responses.
- **Community requests** — connect donor supply with requests from the community.
- **Volunteer delivery workflow** — review, accept, and manage delivery assignments.
- **QR-based handoffs** — support pickup and delivery verification.
- **Role-aware dashboards** — show workspace information and actions according to account role.
- **Activity and calendar views** — present platform activity, impact metrics, and scheduled events.
- **Location-aware workflows** — support location information for coordinating food movement.

## 🔄 How NourishNet works

```mermaid
flowchart LR
    A["🥗 Food donor"] --> B["Publish donation"]
    C["🤝 Food recipient"] --> D["Browse food / submit request"]
    B --> E["Offer coordination"]
    D --> E
    E --> F["Volunteer delivery"]
    F --> G["Pickup QR verification"]
    G --> H["Delivery QR verification"]
    H --> I["Food received"]
```

## 🧰 Technology

| Layer | Technologies |
|---|---|
| Application | Next.js 16, React 19, TypeScript |
| UI | Tailwind CSS, Lucide icons |
| Authentication | Clerk |
| Database | Neon serverless PostgreSQL |
| Data access | Drizzle ORM |
| Maps and location UI | Leaflet |
| QR scanning | ZXing browser |

## 🏁 Getting started

### Prerequisites

- Node.js (use a current LTS release)
- npm
- A Neon PostgreSQL database
- A Clerk application

### 1. Clone the repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd nourish_net
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create your local environment file from the example:

```bash
cp .env.example .env.local
```

On Windows PowerShell, use:

```powershell
Copy-Item .env.example .env.local
```

Fill in the required values for your Clerk, Neon, and any other integrations used by the project. **Never commit `.env`, `.env.local`, or production secrets.**

### 4. Set up the database

Use the database setup and migration workflow configured in this repository. Make sure your Neon database schema is up to date before starting the application.

### 5. Run the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### 6. Create a production build

```bash
npm run build
npm run start
```

## 🗂️ Project structure

The application follows the Next.js App Router structure. Key areas include:

```text
.
├── app/                  # Routes, pages, layouts and API handlers
├── components/           # Shared UI and dashboard components
├── lib/                  # Database, dashboard and application utilities
├── public/               # Static assets
├── docs/                 # Project documentation graphics
├── drizzle.config.ts     # Drizzle ORM configuration
├── proxy.ts              # Clerk request middleware
└── package.json
```

*The exact folders and files may evolve as the application grows.*

## 🔐 Security notes

- Keep all secret keys and database credentials in environment variables.
- Do not commit `.env` or `.env.local`.
- Keep privileged database operations on the server.
- Validate and authorize API requests on the server; hiding a UI action is not a substitute for authorization.
- Use separate development and production credentials where possible.

## 🧭 Project direction

NourishNet is being developed to strengthen local food-rescue networks through better coordination between donors, recipient organisations, and volunteers. The platform can continue to grow with improved logistics, reporting, and community partnerships.

## 🤝 Contributing

Contributions, bug reports, and thoughtful suggestions are welcome.

1. Fork the repository.
2. Create a feature branch: `git checkout -b feature/your-feature`.
3. Commit your changes: `git commit -m "Describe your change"`.
4. Push the branch and open a pull request.

Please keep changes focused, protect user data, and document any new environment variables or setup steps.

## 📄 License

No license has been specified yet. Unless a license is added to this repository, the project remains subject to the default copyright rules.

---

<div align="center">

**NourishNet**  
*Good food. Better tomorrow.* 🌿

</div>
