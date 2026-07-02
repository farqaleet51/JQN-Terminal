const sql = require('mssql');

const config = {
    server: 'localhost',
    database: 'jqn_db',
    user: 'sa',  // or 'jqn_user' if you used that
    password: 'YourStrongPassword123!',
    options: {
        trustServerCertificate: true,
        encrypt: false,
        enableArithAbort: true
    }
};

async function testConnection() {
    try {
        console.log('🔌 Attempting to connect with SQL Authentication...');
        const pool = await sql.connect(config);
        console.log('✅ Connected successfully!');
        
        const result = await pool.request().query('SELECT @@VERSION AS version');
        console.log('📊 SQL Version:', result.recordset[0].version);
        
        await pool.close();
        console.log('✅ Connection closed.');
    } catch (error) {
        console.error('❌ Connection failed:', error.message);
        if (error.code === 'ELOGIN') {
            console.error('💡 Login failed - check username and password');
        }
    }
}

testConnection();