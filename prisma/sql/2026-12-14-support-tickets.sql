-- Support tickets: one conversation, many messages.
--
-- Additive and idempotent, like every file in this directory: the build applies
-- the whole set on every deploy, and a re-run must change nothing.
--
-- `Ticket.number` is a real sequence rather than `count(*) + 1`. Two customers
-- opening a ticket in the same second must not be offered the same number, and
-- a number that changes when a ticket is deleted is not a number anyone can
-- quote on the phone.
CREATE SEQUENCE IF NOT EXISTS "Ticket_number_seq";

CREATE TABLE IF NOT EXISTS "Ticket" (
   "id"            TEXT         NOT NULL,
   "number"        INTEGER      NOT NULL DEFAULT nextval('"Ticket_number_seq"'),
   "subject"       TEXT         NOT NULL,
   "status"        TEXT         NOT NULL DEFAULT 'OPEN',
   "priority"      TEXT         NOT NULL DEFAULT 'NORMAL',
   "customerId"    TEXT         NOT NULL,
   "orderId"       TEXT,
   "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
   "closedAt"      TIMESTAMP(3),
   "createdAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
   "updatedAt"     TIMESTAMP(3) NOT NULL,

   CONSTRAINT "Ticket_pkey" PRIMARY KEY ("id")
);

-- The sequence is owned by the column so a `DROP TABLE` takes it too, and so a
-- future migration cannot accidentally hand out numbers already used.
ALTER SEQUENCE "Ticket_number_seq" OWNED BY "Ticket"."number";

CREATE UNIQUE INDEX IF NOT EXISTS "Ticket_number_key" ON "Ticket" ("number");

-- The customer's own list, and the two orderings the agent's queue uses.
CREATE INDEX IF NOT EXISTS "Ticket_customerId_lastMessageAt_idx"
   ON "Ticket" ("customerId", "lastMessageAt");
CREATE INDEX IF NOT EXISTS "Ticket_status_lastMessageAt_idx"
   ON "Ticket" ("status", "lastMessageAt");
CREATE INDEX IF NOT EXISTS "Ticket_status_priority_lastMessageAt_idx"
   ON "Ticket" ("status", "priority", "lastMessageAt");

DO $$
BEGIN
   IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'TicketStatus') THEN
      CREATE TYPE "TicketStatus" AS ENUM ('OPEN', 'PENDING', 'RESOLVED', 'CLOSED');
   END IF;

   IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'TicketPriority') THEN
      CREATE TYPE "TicketPriority" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'URGENT');
   END IF;
END
$$;

CREATE TABLE IF NOT EXISTS "TicketMessage" (
   "id"         TEXT         NOT NULL,
   "ticketId"   TEXT         NOT NULL,
   "body"       TEXT         NOT NULL,
   "authorId"   TEXT         NOT NULL,
   "fromStaff"  BOOLEAN      NOT NULL DEFAULT false,
   "readAt"     TIMESTAMP(3),
   "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

   CONSTRAINT "TicketMessage_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "TicketMessage_ticketId_createdAt_idx"
   ON "TicketMessage" ("ticketId", "createdAt");

-- Deleting a ticket removes its thread; a thread row never outlives its ticket
-- and has no meaning without one.
DO $$
BEGIN
   IF NOT EXISTS (
      SELECT 1 FROM pg_constraint WHERE conname = 'TicketMessage_ticketId_fkey'
   ) THEN
      ALTER TABLE "TicketMessage"
         ADD CONSTRAINT "TicketMessage_ticketId_fkey"
         FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id")
         ON DELETE CASCADE ON UPDATE CASCADE;
   END IF;

   IF NOT EXISTS (
      SELECT 1 FROM pg_constraint WHERE conname = 'Ticket_customerId_fkey'
   ) THEN
      ALTER TABLE "Ticket"
         ADD CONSTRAINT "Ticket_customerId_fkey"
         FOREIGN KEY ("customerId") REFERENCES "User"("id")
         ON DELETE RESTRICT ON UPDATE CASCADE;
   END IF;

   IF NOT EXISTS (
      SELECT 1 FROM pg_constraint WHERE conname = 'Ticket_orderId_fkey'
   ) THEN
      ALTER TABLE "Ticket"
         ADD CONSTRAINT "Ticket_orderId_fkey"
         FOREIGN KEY ("orderId") REFERENCES "Order"("id")
         ON DELETE SET NULL ON UPDATE CASCADE;
   END IF;

   IF NOT EXISTS (
      SELECT 1 FROM pg_constraint WHERE conname = 'TicketMessage_authorId_fkey'
   ) THEN
      ALTER TABLE "TicketMessage"
         ADD CONSTRAINT "TicketMessage_authorId_fkey"
         FOREIGN KEY ("authorId") REFERENCES "User"("id")
         ON DELETE RESTRICT ON UPDATE CASCADE;
   END IF;
END
$$;

-- A ticket whose status is not one the enum knows is a row no screen can render.
-- Prisma declares the column as the enum type; these catches a table that was
-- created by an older version of this file.
DO $$
BEGIN
   IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_name = 'Ticket' AND column_name = 'status'
        AND data_type <> 'USER-DEFINED'
   ) THEN
      ALTER TABLE "Ticket"
         ALTER COLUMN "status" DROP DEFAULT,
         ALTER COLUMN "status" TYPE "TicketStatus" USING "status"::"TicketStatus",
         ALTER COLUMN "status" SET DEFAULT 'OPEN';
   END IF;

   IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_name = 'Ticket' AND column_name = 'priority'
        AND data_type <> 'USER-DEFINED'
   ) THEN
      ALTER TABLE "Ticket"
         ALTER COLUMN "priority" DROP DEFAULT,
         ALTER COLUMN "priority" TYPE "TicketPriority" USING "priority"::"TicketPriority",
         ALTER COLUMN "priority" SET DEFAULT 'NORMAL';
   END IF;
END
$$;
