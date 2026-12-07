
SELECT 'CREATE DATABASE identity_db'
WHERE NOT EXISTS (
    SELECT FROM pg_database WHERE datname = 'identity_db'
) \gexec

SELECT 'CREATE DATABASE catalog_db'
WHERE NOT EXISTS (
    SELECT FROM pg_database WHERE datname = 'catalog_db'
) \gexec

SELECT 'CREATE DATABASE customers_db'
WHERE NOT EXISTS (
    SELECT FROM pg_database WHERE datname = 'customers_db'
) \gexec

SELECT 'CREATE DATABASE inventory_db'
WHERE NOT EXISTS (
    SELECT FROM pg_database WHERE datname = 'inventory_db'
) \gexec

SELECT 'CREATE DATABASE ordering_db'
WHERE NOT EXISTS (
    SELECT FROM pg_database WHERE datname = 'ordering_db'
) \gexec

SELECT 'CREATE DATABASE notifications_db'
WHERE NOT EXISTS (
    SELECT FROM pg_database WHERE datname = 'notifications_db'
) \gexec
