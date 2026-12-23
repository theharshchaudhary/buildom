-- A photo for each service, shown on workers without their own.
ALTER TABLE "ServiceCategory" ADD COLUMN "imageKey" TEXT;
