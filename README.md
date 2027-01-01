🍕 Crust Pizza POS System

A restaurant Point of Sale (POS) application developed for Crust Pizza to simplify daily restaurant operations, order processing, billing, and kitchen printing.

📌 Project Overview

Crust Pizza POS is a software project designed to manage restaurant orders and billing through a digital interface. It includes a React-based frontend and a separate Node.js printing service.

✨ Features

* Cashier interface
* Dine-in, takeaway and delivery order management
* Menu and category management
* Order subtotal and total calculation
* Discount handling
* Counter and kitchen receipt printing
* Separate kitchen printing support
* Printer configuration
* Admin functionality for managing menu items and deals

🛠️ Technologies Used

* React.js
* JavaScript
* HTML5
* CSS3
* Node.js
* Express.js
* Vite

📂 Project Structure

Restaurant/
├── frontend/
│   ├── public/
│   ├── src/
│   └── package.json
│
├── print-agent/
│   ├── server.js
│   ├── config.example.json
│   └── package.json
│
├── .gitignore
└── README.md

🚀 Getting Started

1. Clone the repository

git clone YOUR_GITHUB_REPOSITORY_URL

2. Run the frontend

cd frontend
npm install
npm run dev

3. Run the printing service

Open another terminal:

cd print-agent
npm install
node server.js

Configure your local printer settings using the sample configuration file before running the printing service.

🎯 Project Objective

The objective of this project is to develop a practical restaurant management solution while gaining hands-on experience in frontend development, backend integration, order management, and hardware-based receipt printing.

👩‍💻 Developer

Developed by: Hania Mushtaq

Software Engineering Student

Project: Crust Pizza POS System
