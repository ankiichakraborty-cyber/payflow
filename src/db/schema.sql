-- PayFlow schema for SQL Server / Azure SQL. Safe to run more than once.

IF OBJECT_ID('dbo.PaymentOrders', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.PaymentOrders (
    Id                UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_PaymentOrders PRIMARY KEY DEFAULT NEWID(),
    MerchantReference NVARCHAR(100)    NOT NULL,
    AmountMinor       BIGINT           NOT NULL CONSTRAINT CK_PaymentOrders_Amount CHECK (AmountMinor > 0),
    Currency          CHAR(3)          NOT NULL,
    Status            NVARCHAR(20)     NOT NULL CONSTRAINT DF_PaymentOrders_Status DEFAULT 'CREATED',
    CustomerEmail     NVARCHAR(254)    NOT NULL,
    CreatedBy         NVARCHAR(200)    NOT NULL,
    CreatedAt         DATETIME2        NOT NULL CONSTRAINT DF_PaymentOrders_CreatedAt DEFAULT SYSUTCDATETIME(),
    UpdatedAt         DATETIME2        NOT NULL CONSTRAINT DF_PaymentOrders_UpdatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_PaymentOrders_MerchantReference UNIQUE (MerchantReference)
  );
  CREATE INDEX IX_PaymentOrders_CreatedBy ON dbo.PaymentOrders (CreatedBy, CreatedAt DESC);
END;

IF OBJECT_ID('dbo.WebhookEvents', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.WebhookEvents (
    EventId     NVARCHAR(100)  NOT NULL CONSTRAINT PK_WebhookEvents PRIMARY KEY, -- provider event id = idempotency key
    Type        NVARCHAR(50)   NOT NULL,
    PaymentId   NVARCHAR(100)  NOT NULL,
    Status      NVARCHAR(20)   NOT NULL CONSTRAINT DF_WebhookEvents_Status DEFAULT 'RECEIVED',
    ReceivedAt  DATETIME2      NOT NULL CONSTRAINT DF_WebhookEvents_ReceivedAt DEFAULT SYSUTCDATETIME(),
    ProcessedAt DATETIME2      NULL,
    Error       NVARCHAR(1000) NULL
  );
END;
