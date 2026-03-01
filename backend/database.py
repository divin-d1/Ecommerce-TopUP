import sqlite3
import datetime
import os

DB_PATH = "wallet.db"

def get_connection():
    return sqlite3.connect(DB_PATH)

def init_db():
    conn = get_connection()
    cursor = conn.cursor()
    
    # Create Cards table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS cards (
            uid TEXT PRIMARY KEY,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    
    # Create Wallet table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS wallet (
            uid TEXT PRIMARY KEY,
            balance INTEGER DEFAULT 0,
            FOREIGN KEY(uid) REFERENCES cards(uid)
        )
    ''')
    
    # Create Products table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS products (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            price INTEGER NOT NULL
        )
    ''')
    
    # Create Transactions table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS transactions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            uid TEXT NOT NULL,
            type TEXT NOT NULL,
            amount INTEGER NOT NULL,
            product_id INTEGER,
            timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(uid) REFERENCES cards(uid),
            FOREIGN KEY(product_id) REFERENCES products(id)
        )
    ''')
    
    # Pre-populate products if empty
    cursor.execute('SELECT count(*) FROM products')
    if cursor.fetchone()[0] == 0:
        products = [
            ("Loose Fit Hoodie", 25000),
            ("Polo with Contrast Trims", 21200),
            ("Gradient Graphic T-shirt", 14500),
            ("Striped Jacket", 12000),
            ("Neon Rebellion Hoodie", 30000)
        ]
        cursor.executemany('INSERT INTO products (name, price) VALUES (?, ?)', products)
    
    conn.commit()
    conn.close()

def ensure_card_exists(uid: str, cursor: sqlite3.Cursor):
    """Ensures a card and its wallet exist."""
    cursor.execute("SELECT uid FROM cards WHERE uid = ?", (uid,))
    if not cursor.fetchone():
        cursor.execute("INSERT INTO cards (uid) VALUES (?)", (uid,))
        cursor.execute("INSERT INTO wallet (uid, balance) VALUES (?, 0)", (uid,))

def process_topup(uid: str, amount: int) -> dict:
    """
    Safe Wallet Update for Top-Up.
    Atomic transaction: updates balance and logs transaction.
    """
    conn = get_connection()
    cursor = conn.cursor()
    try:
        conn.execute("BEGIN TRANSACTION")
        ensure_card_exists(uid, cursor)
        
        # Update balance
        cursor.execute("UPDATE wallet SET balance = balance + ? WHERE uid = ?", (amount, uid))
        
        # Log transaction
        cursor.execute("INSERT INTO transactions (uid, type, amount) VALUES (?, 'TOPUP', ?)", (uid, amount))
        
        # Get new balance
        cursor.execute("SELECT balance FROM wallet WHERE uid = ?", (uid,))
        new_balance = cursor.fetchone()[0]
        
        conn.commit()
        return {"success": True, "new_balance": new_balance}
    except Exception as e:
        conn.rollback()
        return {"success": False, "error": str(e)}
    finally:
        conn.close()

def process_payment(uid: str, product_id: int, quantity: int) -> dict:
    """
    Safe Wallet Update for Payment.
    Atomic transaction: checks balance, deducts, and logs transaction.
    """
    conn = get_connection()
    cursor = conn.cursor()
    try:
        conn.execute("BEGIN TRANSACTION")
        ensure_card_exists(uid, cursor)
        
        # Get product price
        cursor.execute("SELECT name, price FROM products WHERE id = ?", (product_id,))
        product = cursor.fetchone()
        if not product:
            conn.rollback()
            return {"success": False, "error": "Product not found"}
        
        product_name, price = product
        total_cost = price * quantity
        
        # Check balance
        cursor.execute("SELECT balance FROM wallet WHERE uid = ?", (uid,))
        current_balance = cursor.fetchone()[0]
        
        if current_balance < total_cost:
            conn.rollback()
            return {"success": False, "error": f"Insufficient balance. Cost: {total_cost}, Balance: {current_balance}"}
        
        # Deduct balance
        cursor.execute("UPDATE wallet SET balance = balance - ? WHERE uid = ?", (total_cost, uid))
        
        # Log transaction
        cursor.execute("INSERT INTO transactions (uid, type, amount, product_id) VALUES (?, 'PAYMENT', ?, ?)", 
                       (uid, total_cost, product_id))
        
        # Get new balance
        cursor.execute("SELECT balance FROM wallet WHERE uid = ?", (uid,))
        new_balance = cursor.fetchone()[0]
        
        conn.commit()
        return {
            "success": True, 
            "new_balance": new_balance, 
            "product_name": product_name, 
            "total_cost": total_cost
        }
    except Exception as e:
        conn.rollback()
        return {"success": False, "error": str(e)}
    finally:
        conn.close()

def get_products():
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id, name, price FROM products")
    products = [{"id": row[0], "name": row[1], "price": row[2]} for row in cursor.fetchall()]
    conn.close()
    return products

def get_balance(uid: str):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT balance FROM wallet WHERE uid = ?", (uid,))
    row = cursor.fetchone()
    conn.close()
    return row[0] if row else 0
