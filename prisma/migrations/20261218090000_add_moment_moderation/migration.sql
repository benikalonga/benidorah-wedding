-- AlterTable
ALTER TABLE "guests" ADD COLUMN     "moments_hidden" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "moments" ADD COLUMN     "deleted_by_guest_at" TIMESTAMP(3);
