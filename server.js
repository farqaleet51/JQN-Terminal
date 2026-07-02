const express = require('express');
const path = require('path');
const sql = require('mssql');

const app = express();
const DEFAULT_PORT = Number(process.env.PORT) || 3000;

app.use(express.json());
app.use(express.static(__dirname));

// Updated database configuration with SQL Authentication (working!)
const dbConfig = {
    server: 'localhost',
    database: 'jqn_db',
    user: 'sa',
    password: 'YourStrongPassword123!',
    options: {
        trustServerCertificate: true,
        encrypt: false,
        enableArithAbort: true
    },
    pool: {
        max: 10,
        min: 0,
        idleTimeoutMillis: 30000
    }
};

let pool;
let dbReady = false;

async function initDb() {
    try {
        pool = await sql.connect(dbConfig);
        dbReady = true;
        
        // Create transactions table if it doesn't exist
        await pool.request().query(`
            IF OBJECT_ID(N'dbo.transactions', N'U') IS NULL
            BEGIN
                CREATE TABLE dbo.transactions (
                    id INT IDENTITY(1,1) PRIMARY KEY,
                    type NVARCHAR(50) NOT NULL,
                    category NVARCHAR(100) NOT NULL,
                    donor NVARCHAR(255) NOT NULL,
                    payment NVARCHAR(50) NOT NULL,
                    amount DECIMAL(12,2) NOT NULL,
                    details NVARCHAR(500) NULL,
                    created_at DATETIME2 NOT NULL DEFAULT GETDATE()
                );
                PRINT 'Table "transactions" created successfully.';
            END
            ELSE
            BEGIN
                PRINT 'Table "transactions" already exists.';
            END
        `);
        console.log('✅ Connected to SQL Server database successfully!');
        console.log(`📊 Database: ${dbConfig.database}`);
        console.log(`🔐 Authentication: SQL Authentication (${dbConfig.user})`);
    } catch (error) {
        console.error('❌ SQL Server connection failed:', error.message);
        console.log('💡 Connection details:');
        console.log(`   Server: ${dbConfig.server}`);
        console.log(`   Database: ${dbConfig.database}`);
        console.log(`   User: ${dbConfig.user}`);
        console.log('💡 Please check:');
        console.log('   1. SQL Server is running');
        console.log('   2. Mixed Mode Authentication is enabled');
        console.log('   3. The sa user exists and password is correct');
    }
}

app.get('/api/health', async (req, res) => {
    if (!dbReady || !pool) {
        return res.status(503).json({ ok: false, message: 'SQL Server is not connected yet' });
    }

    try {
        await pool.request().query('SELECT 1 AS ok');
        res.json({ ok: true, message: 'JQN backend is running with SQL Server' });
    } catch (error) {
        res.status(503).json({ ok: false, message: error.message });
    }
});

app.post('/api/transactions', async (req, res) => {
    const { type, category, donor, payment, amount, details } = req.body;

    if (!dbReady || !pool) {
        return res.status(503).json({ error: 'Database is not connected' });
    }

    if (!type || !category || !donor || !payment || amount === undefined) {
        return res.status(400).json({ 
            error: 'Missing required transaction fields',
            required: ['type', 'category', 'donor', 'payment', 'amount']
        });
    }

    try {
        const result = await pool.request()
            .input('type', sql.NVarChar(50), type)
            .input('category', sql.NVarChar(100), category)
            .input('donor', sql.NVarChar(255), donor)
            .input('payment', sql.NVarChar(50), payment)
            .input('amount', sql.Decimal(12, 2), Number(amount))
            .input('details', sql.NVarChar(500), details || null)
            .query(`
                INSERT INTO dbo.transactions (type, category, donor, payment, amount, details)
                OUTPUT INSERTED.id, INSERTED.created_at
                VALUES (@type, @category, @donor, @payment, @amount, @details)
            `);

        res.status(201).json({ 
            id: result.recordset[0].id,
            created_at: result.recordset[0].created_at,
            message: 'Transaction saved successfully' 
        });
    } catch (error) {
        console.error('Error saving transaction:', error.message);
        res.status(500).json({ 
            error: 'Failed to save transaction', 
            details: error.message 
        });
    }
});

app.get('/api/transactions', async (req, res) => {
    if (!dbReady || !pool) {
        return res.status(503).json({ error: 'Database is not connected' });
    }

    try {
        const result = await pool.request().query(`
            SELECT id, type, category, donor, payment, amount, details, created_at
            FROM dbo.transactions 
            ORDER BY created_at DESC
        `);
        res.json({
            count: result.recordset.length,
            transactions: result.recordset
        });
    } catch (error) {
        console.error('Error loading transactions:', error.message);
        res.status(500).json({ 
            error: 'Failed to load transactions', 
            details: error.message 
        });
    }
});

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'Index.html'));
});

// Handle 404 errors
app.use((req, res) => {
    res.status(404).json({ error: 'Endpoint not found' });
});

// Global error handler
app.use((err, req, res, next) => {
    console.error('Server error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
});

async function startServer() {
    await initDb();
    app.listen(DEFAULT_PORT, () => {
        console.log(`🚀 Server listening on http://localhost:${DEFAULT_PORT}`);
        console.log(`📋 Health check: http://localhost:${DEFAULT_PORT}/api/health`);
        console.log(`📊 Transactions: http://localhost:${DEFAULT_PORT}/api/transactions`);
    });
}

startServer();