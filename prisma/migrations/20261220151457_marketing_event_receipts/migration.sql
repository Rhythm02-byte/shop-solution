-- CreateTable
CREATE TABLE "marketing_received_event" (
    "source" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "marketing_received_event_pkey" PRIMARY KEY ("source","eventId")
);
