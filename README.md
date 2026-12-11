#  NovaCode AI — Code Smarter with AI

[![Live](https://img.shields.io/badge/Live%20App-coidai.vercel.app-blue?logo=vercel\&style=for-the-badge)](https://coidai.vercel.app)
[![GitHub](https://img.shields.io/badge/GitHub-Repo-black?logo=github\&style=for-the-badge)](https://github.com/RahulRajGiri15/COID.ai)

**NovaCode AI** is an open-source micro-SaaS platform that boosts developer productivity with **AI-powered code generation**, **live previews**, and a fully interactive **developer workspace**. Built with modern tech like **Next.js**, **Convex**, and **Google Gemini API**, NovaCode empowers developers of all levels to **code faster, smarter, and more intuitively**.

---

##  Key Features

*  **AI-Powered Code Generation** via **Google Gemini API**
*  **Live Preview** with **Sandpack** integration
*  **Interactive Workspace** for real-time development
*  **User Authentication & File Storage** using **Convex**
*  **Premium Features & Monetization** with **PayPal Integration**
*  **Clean UI/UX** with **Shadcn UI**, **Lucide Icons**, and **Tailwind CSS**
*  Designed with scalability in mind and inspired by Figma-like UX principles

---

##  Tech Stack

| Frontend | Backend | APIs & Tools        | UI & Styling            |
| -------- | ------- | ------------------- | ----------------------- |
| Next.js  | Convex  | Google Gemini API   | Tailwind CSS            |
| React    |         | PayPal Payments API | Shadcn UI, Lucide React |
| Sandpack |         |                     | Figma (Design Mockups)  |

---

##  Screenshots
![Screenshot 2025-05-18 142907](https://github.com/user-attachments/assets/db695eda-5634-4f1e-90a6-1ad4013c700a)
![Screenshot 2025-05-18 142917](https://github.com/user-attachments/assets/efcc43e3-6009-46df-9beb-af22b7a0a739)
![Screenshot 2025-05-18 143345](https://github.com/user-attachments/assets/e026cf96-4e7d-44df-9902-8e8cf1df89a9)
![Screenshot 2025-05-18 142949](https://github.com/user-attachments/assets/d47d1572-0779-4dcc-a2af-1bd206d90183)
![Screenshot 2025-05-18 143345](https://github.com/user-attachments/assets/bdec691b-8831-4af8-a17d-cda8bdcec33b)
![Screenshot 2025-05-18 143354](https://github.com/user-attachments/assets/09cf950b-afff-4763-ae22-06175c6f3129)
![Screenshot 2025-05-18 143410](https://github.com/user-attachments/assets/ff440184-97a1-4a71-be32-923823bb41b2)
![Screenshot 2025-05-18 143441](https://github.com/user-attachments/assets/20c1756a-0ec2-48d7-acbe-5d290b994cfc)




##  Live Demo

Visit the live app: [**coidai.vercel.app**](https://coidai.vercel.app)

---

##  Installation & Setup

```bash
# Clone the repository
git clone https://github.com/RahulRajGiri15/COID.ai
cd COID.ai

# Install dependencies
npm install

# Set up environment variables (create a .env.local file)
# Include keys for Convex, Google sign-in, Gemini API and PayPal.
# AI settings (names only):
#   GEMINI_API_KEY          the Gemini key, kept on the server
#   SESSION_SECRET          a long random text that signs the sign-in cookie
#   AGENT_PROVIDER          optional: "gemini" (default) or "openai"
#   AGENT_MODEL             optional: the model to use
#   AGENT_FALLBACK_MODELS   optional: models to try when the first is busy
#   OPENAI_API_KEY, OPENAI_BASE_URL   for OpenAI-style services (OpenAI, Ollama, OpenRouter)

# Run the tests
npm test

# Start the development server
npm run dev

# Visit localhost:3000
```

---

##  Project Structure Overview

* `app/` — Main Next.js routes and layouts
* `components/` — UI components built with Shadcn and Lucide
* `lib/` — API utilities and helpers (e.g., Gemini, PayPal)
* `convex/` — Convex backend logic for data storage and sessions

---

##  Future Improvements

*  Role-based access control
*  Usage analytics and dashboards
*  Plugin support for third-party APIs
*  Multi-language code generation

---

##  Author

Made with ❤️ by **Rahul Kumar Giri**

*  [Portfolio](https://rahulkumargiri.vercel.app/)
*  [GitHub](https://github.com/RahulRajGiri15)
*  [LinkedIn](https://www.linkedin.com/in/rahulkumargiri15/)


