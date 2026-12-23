-- CreateEnum
CREATE TYPE "PricingModel" AS ENUM ('FIXED', 'HOURLY', 'HALF_DAY', 'FULL_DAY');

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "emergencyFee" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "hours" INTEGER,
ADD COLUMN     "isEmergency" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "pricingModel" "PricingModel" NOT NULL DEFAULT 'FIXED';

-- AlterTable
ALTER TABLE "WorkerProfile" ADD COLUMN     "acceptsEmergency" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "fullDayRate" INTEGER,
ADD COLUMN     "halfDayRate" INTEGER,
ADD COLUMN     "workDays" INTEGER[] DEFAULT ARRAY[0, 1, 2, 3, 4, 5, 6]::INTEGER[],
ADD COLUMN     "workEndHour" INTEGER NOT NULL DEFAULT 20,
ADD COLUMN     "workStartHour" INTEGER NOT NULL DEFAULT 7;

-- CreateTable
CREATE TABLE "Message" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Message_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Message_bookingId_createdAt_idx" ON "Message"("bookingId", "createdAt");

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
