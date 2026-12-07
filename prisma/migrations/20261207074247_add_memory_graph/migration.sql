-- CreateTable
CREATE TABLE "Setting" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "value" TEXT NOT NULL,
    "updatedAt" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "UserAccount" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "lastLoginAt" TEXT,
    "createdAt" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "Project" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "rootPath" TEXT NOT NULL,
    "createdAt" TEXT NOT NULL,
    "updatedAt" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "Item" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "sourceApp" TEXT NOT NULL,
    "metadata" TEXT NOT NULL,
    "createdAt" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "BrainAsset" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT,
    "filePath" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "ocrText" TEXT NOT NULL,
    "createdAt" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "AuditEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT,
    "actorType" TEXT NOT NULL,
    "actorId" TEXT,
    "eventType" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "details" TEXT NOT NULL,
    "createdAt" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "AgentRun" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "agentId" TEXT NOT NULL,
    "parentRunId" TEXT,
    "depth" INTEGER NOT NULL DEFAULT 0,
    "task" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "plan" TEXT,
    "budgetJson" TEXT NOT NULL,
    "stateJson" TEXT NOT NULL DEFAULT '{}',
    "tokensUsed" INTEGER NOT NULL DEFAULT 0,
    "costUsd" REAL NOT NULL DEFAULT 0,
    "result" TEXT,
    "error" TEXT,
    "lockedUntil" DATETIME,
    "lockToken" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "RunStep" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "runId" TEXT NOT NULL,
    "idx" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "name" TEXT,
    "inputJson" TEXT NOT NULL,
    "outputJson" TEXT NOT NULL,
    "decision" TEXT,
    "tokens" INTEGER NOT NULL DEFAULT 0,
    "costUsd" REAL NOT NULL DEFAULT 0,
    "latencyMs" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RunStep_runId_fkey" FOREIGN KEY ("runId") REFERENCES "AgentRun" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Checkpoint" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "runId" TEXT NOT NULL,
    "stepIdx" INTEGER NOT NULL,
    "tool" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "beforeJson" TEXT NOT NULL,
    "restoredAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Checkpoint_runId_fkey" FOREIGN KEY ("runId") REFERENCES "AgentRun" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Artifact" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "runId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Artifact_runId_fkey" FOREIGN KEY ("runId") REFERENCES "AgentRun" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PermissionAudit" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "runId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "tool" TEXT NOT NULL,
    "decision" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "argsHash" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "ChatThreadDB" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "projectId" TEXT,
    "agentId" TEXT NOT NULL,
    "modelId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "ChatMessageDB" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "threadId" TEXT NOT NULL,
    "idx" INTEGER NOT NULL DEFAULT 0,
    "role" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "agentId" TEXT,
    "agentName" TEXT,
    "modelLabel" TEXT,
    "latencyMs" INTEGER,
    "citations" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChatMessageDB_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "ChatThreadDB" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MemoryNode" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "scope" TEXT NOT NULL,
    "project" TEXT,
    "type" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "entities" TEXT NOT NULL,
    "cites" TEXT NOT NULL,
    "embedding" TEXT NOT NULL,
    "createdAt" INTEGER NOT NULL,
    "updatedAt" INTEGER NOT NULL,
    "usageCount" INTEGER NOT NULL DEFAULT 0,
    "lastUsed" INTEGER NOT NULL
);

-- CreateTable
CREATE TABLE "MemoryEdge" (
    "src" TEXT NOT NULL,
    "dst" TEXT NOT NULL,
    "rel" TEXT NOT NULL,
    "createdAt" INTEGER NOT NULL,

    PRIMARY KEY ("src", "dst", "rel"),
    CONSTRAINT "MemoryEdge_src_fkey" FOREIGN KEY ("src") REFERENCES "MemoryNode" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MemoryEdge_dst_fkey" FOREIGN KEY ("dst") REFERENCES "MemoryNode" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "UserAccount_email_key" ON "UserAccount"("email");

-- CreateIndex
CREATE INDEX "AgentRun_status_idx" ON "AgentRun"("status");

-- CreateIndex
CREATE INDEX "AgentRun_parentRunId_idx" ON "AgentRun"("parentRunId");

-- CreateIndex
CREATE UNIQUE INDEX "RunStep_runId_idx_key" ON "RunStep"("runId", "idx");

-- CreateIndex
CREATE INDEX "Checkpoint_runId_idx" ON "Checkpoint"("runId");

-- CreateIndex
CREATE UNIQUE INDEX "Artifact_runId_key_version_key" ON "Artifact"("runId", "key", "version");

-- CreateIndex
CREATE INDEX "PermissionAudit_runId_idx" ON "PermissionAudit"("runId");

-- CreateIndex
CREATE INDEX "ChatThreadDB_projectId_idx" ON "ChatThreadDB"("projectId");

-- CreateIndex
CREATE INDEX "ChatThreadDB_agentId_idx" ON "ChatThreadDB"("agentId");

-- CreateIndex
CREATE INDEX "ChatThreadDB_updatedAt_idx" ON "ChatThreadDB"("updatedAt");

-- CreateIndex
CREATE INDEX "ChatMessageDB_threadId_idx" ON "ChatMessageDB"("threadId");

-- CreateIndex
CREATE INDEX "MemoryNode_scope_idx" ON "MemoryNode"("scope");

-- CreateIndex
CREATE INDEX "MemoryNode_project_idx" ON "MemoryNode"("project");

-- CreateIndex
CREATE INDEX "MemoryNode_type_idx" ON "MemoryNode"("type");

-- CreateIndex
CREATE INDEX "MemoryNode_updatedAt_idx" ON "MemoryNode"("updatedAt" DESC);

-- CreateIndex
CREATE INDEX "MemoryEdge_src_idx" ON "MemoryEdge"("src");

-- CreateIndex
CREATE INDEX "MemoryEdge_dst_idx" ON "MemoryEdge"("dst");
