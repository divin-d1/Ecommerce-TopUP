# RFID Wallet Transaction System

An **End-to-End RFID Wallet Payment System** utilizing ESP8266, MQTT, HTTP, and WebSockets. This system implements a complete architecture for managing RFID smart wallets, supporting both Top-Up (Credit) and Payment (Debit) operations with a focus on strict protocol separation and safe database transactions.

## 🔗 Live Dashboard URL

http://157.173.101.159:9263

## 🌟 System Architecture & Features

This project was built to meet the specifications of the RFID Wallet Transaction System assessment.

* **Edge Controller (ESP8266):** Reads RFID cards and communicates exclusively via MQTT for status updates and remote command reception.
* **Backend API (FastAPI & SQLite):** Central decision-maker that processes HTTP commands from the dashboard, enforces "Safe Wallet Updates" via atomic SQLite transactions, and translates interactions to MQTT and WebSockets.
* **Web Dashboard (HTML/JS):** Separated into Admin (Top-Up) and Cashier (Payment) interfaces. Communicates to the backend via HTTP for commands and receives real-time updates via WebSockets.
* **Topic Isolation:** Implements strict MQTT topic isolation using the `rfid/deltaForce001/...` namespace.
* **Safe Wallet Update:** Payments are processed as atomic database transactions (All-or-Nothing). Balance updates and ledger records happen simultaneously; failing to save one aborts both.

## 📂 Project Structure

* `/TopUp.ino` - firmware for the ESP8266 Edge Controller.
* `/backend/` - Python FastAPI application, MQTT client, and SQLite database logic.
* `/frontend/` - Static files (HTML, CSS, JS) for the Web Dashboard.

## ⚡ Prerequisites

* Python 3.10+
* Arduino IDE (for ESP8266 flashing)
* Access to a shared MQTT broker (`157.173.101.159:1883`)

## 🛠 Setup Instructions

### 1. Clone the Repository

```bash
git clone https://github.com/divin-d1/TopUp.git
cd TopUp
```

### 2. Backend Setup

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
```

### 3. Start the Backend Server

```bash
uvicorn main:app --host 0.0.0.0 --port 8263
```

This starts the API, connects the backend MQTT client, and runs the WebSocket server. A `wallet.db` SQLite database is automatically generated on the first run.

### 4. Frontend Setup

```bash
cd ../frontend
# Ensure port 9263 is free
nohup python3 -m http.server 9263 > frontend.log 2>&1 &
```

Open the dashboard in your web browser:
`http://<SERVER_IP>:9263`

## 🏷️ Team Namespace

MQTT isolation namespace: **`deltaForce001`**

### Topics
* `rfid/deltaForce001/card/status` (ESP8266 -> Broker)
* `rfid/deltaForce001/card/balance` (ESP8266 -> Broker)
* `rfid/deltaForce001/card/topup` (Backend -> Broker)
* `rfid/deltaForce001/card/pay` (Backend -> Broker)

## 📌 License

Developed for the Week-08 Assessment on End-to-End RFID Wallet Payment System. Educational use only.