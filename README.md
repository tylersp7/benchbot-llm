🧠 BenchBot README

📦 Local Setup Guide
1. Clone the Repo
git clone https://github.com/your-username/benchbot.git
cd benchbot

2. Install Python Backend Dependencies
cd backend
pip install -r requirements.txt
# or individually:
pip install fastapi uvicorn pandas openai python-multipart

3. Install Frontend Dependencies
cd ../frontend
npm install

4. Set Environment Variables
Backend (.env or system env)
OPENAI_API_KEY=your_openai_key
Frontend (Vercel or .env.local)
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=your_clerk_key
NEXT_PUBLIC_STRIPE_PUBLIC_KEY=your_stripe_key

5. Run Locally
Backend
uvicorn benchbot_api:app --reload
Frontend
npm run dev

6. Access App
Visit: http://localhost:3000

🚀 Deployment
Frontend: Vercel
Push frontend folder to GitHub
Import GitHub repo in Vercel
Set environment variables

Deploy 🚀
Backend: Render or Fly.io
Push backend to GitHub
Import to Fly.io
Build command: pip install -r requirements.txt
Start command: uvicorn benchbot_api:app --host 0.0.0.0 --port 8000
Expose port 8000
Set OPENAI_API_KEY in environment variables

🧪 Test Flow
Login via Clerk on frontend
Upload CSV report
Generate AI business summary
Download report / subscribe via Stripe

🧰 Tech Stack
Frontend: React + Clerk + Stripe + Tailwind
Backend: FastAPI + OpenAI + Pandas
Hosting: Vercel + Render

🧑‍💻 Contributors
Built by Tyler Sparks with ❤️ and GPT help!
