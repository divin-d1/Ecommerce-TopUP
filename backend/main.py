import asyncio
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from mqtt_client import MQTTClient
import database

# ==============================
# CONFIG
# ==============================
MQTT_BROKER = "157.173.101.159"
MQTT_PORT = 1883

# ==============================
# FASTAPI INIT
# ==============================
app = FastAPI()
connected_clients = set()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ==============================
# REQUEST MODELS
# ==============================
class TopUpRequest(BaseModel):
    uid: str
    amount: int

class PayRequest(BaseModel):
    uid: str
    product_id: int
    quantity: int

# ==============================
# WEBSOCKET BROADCAST
# ==============================
async def broadcast(message: dict):
    disconnected = []
    for client in connected_clients:
        try:
            await client.send_json(message)
        except:
            disconnected.append(client)

    for client in disconnected:
        connected_clients.remove(client)

# ==============================
# WEBSOCKET ENDPOINT
# ==============================
@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    connected_clients.add(websocket)
    print("WebSocket client connected")
    try:
        while True:
            await websocket.receive_text()  # keep connection alive
    except WebSocketDisconnect:
        connected_clients.remove(websocket)
        print("WebSocket client disconnected")

# ==============================
# MQTT CALLBACK
# ==============================
def mqtt_message_handler(topic: str, payload: dict):
    """
    Called from MQTT thread.
    Forwards updates to WebSocket clients.
    """
    asyncio.run_coroutine_threadsafe(
        broadcast({"topic": topic, "data": payload}),
        loop
    )

# ==============================
# STARTUP
# ==============================
@app.on_event("startup")
async def startup_event():
    global mqtt_client, loop
    loop = asyncio.get_event_loop()
    
    database.init_db()

    mqtt_client = MQTTClient(
        broker_host=MQTT_BROKER,
        broker_port=MQTT_PORT,
        message_callback=mqtt_message_handler
    )
    mqtt_client.start()
    print("Backend started")

# ==============================
# ENDPOINTS
# ==============================
@app.post("/topup")
async def topup(request: TopUpRequest):
    if request.amount <= 0:
        return {"error": "Amount must be positive"}

    # Safe Wallet Update DB transaction
    result = database.process_topup(request.uid, request.amount)
    
    if not result["success"]:
        return {"error": result["error"]}

    # Publish to MQTT (only if DB transaction is successful)
    mqtt_client.publish_topup(request.uid, request.amount)
    
    # Broadcast to dashboard
    asyncio.create_task(
        broadcast({"topic": f"rfid/deltaForce001/card/topup",
                   "data": {"uid": request.uid, "new_balance": result["new_balance"]}})
    )

    return {"status": "Top-up success", "uid": request.uid, "amount": request.amount, "new_balance": result["new_balance"]}

@app.post("/pay")
async def pay(request: PayRequest):
    if request.quantity <= 0:
        return {"error": "Quantity must be positive"}

    # Safe Wallet Update DB transaction (checks balance inside atomically)
    result = database.process_payment(request.uid, request.product_id, request.quantity)
    
    if not result["success"]:
        return {"error": result["error"]}

    # Publish to MQTT (only if DB transaction is successful)
    mqtt_client.publish_pay(request.uid, result["total_cost"])

    # Broadcast to dashboard
    asyncio.create_task(
        broadcast({"topic": f"rfid/deltaForce001/card/pay",
                   "data": {"uid": request.uid, "new_balance": result["new_balance"]}})
    )

    return {
        "status": "Payment success", 
        "uid": request.uid, 
        "deducted_amount": result["total_cost"], 
        "product": result["product_name"],
        "new_balance": result["new_balance"]
    }

@app.get("/products")
async def get_products():
    return {"products": database.get_products()}

@app.get("/balance/{uid}")
async def get_balance(uid: str):
    balance = database.get_balance(uid)
    return {"uid": uid, "balance": balance}