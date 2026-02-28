-- NexusFlow Database Initialization
-- This script runs automatically when PostgreSQL container starts for the first time

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- Create indexes for better search performance
-- (Tables will be created by Drizzle ORM)

-- Grant permissions
GRANT ALL PRIVILEGES ON DATABASE nexusflow TO nexusflow;
