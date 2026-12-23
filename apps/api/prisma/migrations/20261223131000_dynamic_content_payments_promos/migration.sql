-- CreateEnum
CREATE TYPE "OnlineStatus" AS ENUM ('STARTED', 'PAID', 'FAILED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "PlanStatus" AS ENUM ('NONE', 'PROPOSED', 'ACTIVE');

-- CreateEnum
CREATE TYPE "PromoKind" AS ENUM ('PERCENT', 'FIXED');

-- CreateEnum
CREATE TYPE "PromoFor" AS ENUM ('ALL', 'BOOKINGS', 'ORDERS');

-- CreateEnum
CREATE TYPE "Audience" AS ENUM ('ALL', 'CUSTOMER', 'WORKER', 'SUPPLIER');

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "discount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "planStatus" "PlanStatus" NOT NULL DEFAULT 'NONE';

-- AlterTable
ALTER TABLE "MaterialOrder" ADD COLUMN     "discount" INTEGER NOT NULL DEFAULT 0,
ALTER COLUMN "paidMethod" TYPE TEXT USING "paidMethod"::text;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "milestoneId" TEXT,
ADD COLUMN     "online" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "onlinePaymentId" TEXT,
ALTER COLUMN "method" TYPE TEXT USING "method"::text;

-- AlterTable
ALTER TABLE "Product" ALTER COLUMN "category" TYPE TEXT USING "category"::text;

-- AlterTable
ALTER TABLE "Project" ALTER COLUMN "type" TYPE TEXT USING "type"::text;

-- AlterTable
ALTER TABLE "ProjectStage" ADD COLUMN     "nameNe" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "staffRoleId" TEXT;

-- DropEnum
DROP TYPE "PaymentMethod";

-- DropEnum
DROP TYPE "ProductCategory";

-- DropEnum
DROP TYPE "ProjectType";

-- CreateTable
CREATE TABLE "Milestone" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "doneAt" TIMESTAMP(3),

    CONSTRAINT "Milestone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OnlinePayment" (
    "id" TEXT NOT NULL,
    "gateway" TEXT NOT NULL,
    "test" BOOLEAN NOT NULL,
    "userId" TEXT NOT NULL,
    "bookingId" TEXT,
    "milestoneId" TEXT,
    "orderId" TEXT,
    "amount" INTEGER NOT NULL,
    "status" "OnlineStatus" NOT NULL DEFAULT 'STARTED',
    "providerRef" TEXT,
    "payUrl" TEXT,
    "reference" TEXT,
    "surplus" BOOLEAN NOT NULL DEFAULT false,
    "paidAt" TIMESTAMP(3),
    "paidOutAt" TIMESTAMP(3),
    "refundedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OnlinePayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Promo" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "nameNe" TEXT NOT NULL,
    "kind" "PromoKind" NOT NULL,
    "value" INTEGER NOT NULL,
    "maxDiscount" INTEGER,
    "minSpend" INTEGER NOT NULL DEFAULT 0,
    "appliesTo" "PromoFor" NOT NULL DEFAULT 'ALL',
    "automatic" BOOLEAN NOT NULL DEFAULT false,
    "firstOnly" BOOLEAN NOT NULL DEFAULT false,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "totalLimit" INTEGER,
    "perPerson" INTEGER DEFAULT 1,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Promo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PromoUse" (
    "id" TEXT NOT NULL,
    "promoId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "bookingId" TEXT,
    "orderId" TEXT,
    "amount" INTEGER NOT NULL,
    "voided" BOOLEAN NOT NULL DEFAULT false,
    "paidOutAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PromoUse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Favourite" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "workerId" TEXT,
    "shopId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Favourite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TextOverride" (
    "key" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TextOverride_pkey" PRIMARY KEY ("key","locale")
);

-- CreateTable
CREATE TABLE "ListItem" (
    "id" TEXT NOT NULL,
    "list" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "nameNe" TEXT NOT NULL,
    "icon" TEXT NOT NULL DEFAULT 'ellipsis-horizontal',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "stages" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "ListItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Faq" (
    "id" TEXT NOT NULL,
    "questionEn" TEXT NOT NULL,
    "questionNe" TEXT NOT NULL,
    "answerEn" TEXT NOT NULL,
    "answerNe" TEXT NOT NULL,
    "audience" "Audience" NOT NULL DEFAULT 'ALL',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Faq_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Page" (
    "slug" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "titleNe" TEXT NOT NULL,
    "bodyEn" TEXT NOT NULL DEFAULT '',
    "bodyNe" TEXT NOT NULL DEFAULT '',
    "published" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Page_pkey" PRIMARY KEY ("slug")
);

-- CreateTable
CREATE TABLE "Banner" (
    "id" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "titleNe" TEXT NOT NULL,
    "textEn" TEXT NOT NULL DEFAULT '',
    "textNe" TEXT NOT NULL DEFAULT '',
    "imageKey" TEXT,
    "link" TEXT NOT NULL DEFAULT '',
    "audience" "Audience" NOT NULL DEFAULT 'ALL',
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Banner_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Announcement" (
    "id" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "titleNe" TEXT NOT NULL,
    "bodyEn" TEXT NOT NULL,
    "bodyNe" TEXT NOT NULL,
    "audience" "Audience" NOT NULL,
    "city" TEXT,
    "push" BOOLEAN NOT NULL DEFAULT false,
    "sms" BOOLEAN NOT NULL DEFAULT false,
    "email" BOOLEAN NOT NULL DEFAULT false,
    "recipients" INTEGER NOT NULL DEFAULT 0,
    "sent" INTEGER NOT NULL DEFAULT 0,
    "sentById" TEXT,
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Announcement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StaffRole" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "permissions" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StaffRole_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Milestone_bookingId_idx" ON "Milestone"("bookingId");

-- CreateIndex
CREATE UNIQUE INDEX "OnlinePayment_providerRef_key" ON "OnlinePayment"("providerRef");

-- CreateIndex
CREATE INDEX "OnlinePayment_bookingId_idx" ON "OnlinePayment"("bookingId");

-- CreateIndex
CREATE INDEX "OnlinePayment_orderId_idx" ON "OnlinePayment"("orderId");

-- CreateIndex
CREATE INDEX "OnlinePayment_status_createdAt_idx" ON "OnlinePayment"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Promo_code_key" ON "Promo"("code");

-- CreateIndex
CREATE INDEX "Promo_active_automatic_idx" ON "Promo"("active", "automatic");

-- CreateIndex
CREATE UNIQUE INDEX "PromoUse_bookingId_key" ON "PromoUse"("bookingId");

-- CreateIndex
CREATE UNIQUE INDEX "PromoUse_orderId_key" ON "PromoUse"("orderId");

-- CreateIndex
CREATE INDEX "PromoUse_promoId_voided_idx" ON "PromoUse"("promoId", "voided");

-- CreateIndex
CREATE INDEX "PromoUse_userId_idx" ON "PromoUse"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Favourite_userId_workerId_key" ON "Favourite"("userId", "workerId");

-- CreateIndex
CREATE UNIQUE INDEX "Favourite_userId_shopId_key" ON "Favourite"("userId", "shopId");

-- CreateIndex
CREATE UNIQUE INDEX "ListItem_list_key_key" ON "ListItem"("list", "key");

-- CreateIndex
CREATE UNIQUE INDEX "StaffRole_name_key" ON "StaffRole"("name");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_staffRoleId_fkey" FOREIGN KEY ("staffRoleId") REFERENCES "StaffRole"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Milestone" ADD CONSTRAINT "Milestone_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_milestoneId_fkey" FOREIGN KEY ("milestoneId") REFERENCES "Milestone"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateIndex
CREATE UNIQUE INDEX "Payment_onlinePaymentId_key" ON "Payment"("onlinePaymentId");

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_onlinePaymentId_fkey" FOREIGN KEY ("onlinePaymentId") REFERENCES "OnlinePayment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OnlinePayment" ADD CONSTRAINT "OnlinePayment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OnlinePayment" ADD CONSTRAINT "OnlinePayment_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OnlinePayment" ADD CONSTRAINT "OnlinePayment_milestoneId_fkey" FOREIGN KEY ("milestoneId") REFERENCES "Milestone"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OnlinePayment" ADD CONSTRAINT "OnlinePayment_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "MaterialOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PromoUse" ADD CONSTRAINT "PromoUse_promoId_fkey" FOREIGN KEY ("promoId") REFERENCES "Promo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PromoUse" ADD CONSTRAINT "PromoUse_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PromoUse" ADD CONSTRAINT "PromoUse_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PromoUse" ADD CONSTRAINT "PromoUse_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "MaterialOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Favourite" ADD CONSTRAINT "Favourite_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Favourite" ADD CONSTRAINT "Favourite_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "WorkerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Favourite" ADD CONSTRAINT "Favourite_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------- starting content: what used to be fixed in the app ----------

INSERT INTO "ListItem" ("id", "list", "key", "nameEn", "nameNe", "icon", "sortOrder", "stages") VALUES
('material_cement', 'MATERIAL', 'CEMENT', 'Cement', 'सिमेन्ट', 'cube-outline', 10, '[]'::jsonb),
('material_steel', 'MATERIAL', 'STEEL', 'Rods and steel', 'रड र स्टिल', 'reorder-three-outline', 20, '[]'::jsonb),
('material_bricks', 'MATERIAL', 'BRICKS', 'Bricks and blocks', 'इँटा र ब्लक', 'grid-outline', 30, '[]'::jsonb),
('material_sand', 'MATERIAL', 'SAND', 'Sand and gravel', 'बालुवा र गिट्टी', 'layers-outline', 40, '[]'::jsonb),
('material_timber', 'MATERIAL', 'TIMBER', 'Wood and plywood', 'काठ र प्लाइउड', 'leaf-outline', 50, '[]'::jsonb),
('material_roofing', 'MATERIAL', 'ROOFING', 'Roofing', 'छाना', 'home-outline', 60, '[]'::jsonb),
('material_tiles', 'MATERIAL', 'TILES', 'Tiles and marble', 'टायल र मार्बल', 'apps-outline', 70, '[]'::jsonb),
('material_paint', 'MATERIAL', 'PAINT', 'Paint', 'रङ', 'color-palette-outline', 80, '[]'::jsonb),
('material_plumbing', 'MATERIAL', 'PLUMBING', 'Plumbing', 'प्लम्बिङ', 'water-outline', 90, '[]'::jsonb),
('material_electrical', 'MATERIAL', 'ELECTRICAL', 'Electrical', 'बिजुली', 'flash-outline', 100, '[]'::jsonb),
('material_tools', 'MATERIAL', 'TOOLS', 'Tools', 'औजार', 'hammer-outline', 110, '[]'::jsonb),
('material_other', 'MATERIAL', 'OTHER', 'Other', 'अन्य', 'ellipsis-horizontal', 120, '[]'::jsonb),
('project_type_new_build', 'PROJECT_TYPE', 'NEW_BUILD', 'New house', 'नयाँ घर', 'home-outline', 10, '[{"en":"Design and drawings","ne":"डिजाइन र नक्सा"},{"en":"Municipality permit","ne":"नगरपालिकाको अनुमति"},{"en":"Foundation","ne":"जग"},{"en":"Pillars and slabs","ne":"पिलर र ढलान"},{"en":"Walls and plaster","ne":"गारो र प्लास्टर"},{"en":"Plumbing and electrical","ne":"प्लम्बिङ र बिजुली"},{"en":"Tiles, paint and fittings","ne":"टायल, रङ र फिटिङ"},{"en":"Final check","ne":"अन्तिम जाँच"}]'::jsonb),
('project_type_renovation', 'PROJECT_TYPE', 'RENOVATION', 'Renovation', 'पुनर्निर्माण', 'construct-outline', 20, '[{"en":"Design and drawings","ne":"डिजाइन र नक्सा"},{"en":"Removing the old work","ne":"पुरानो काम हटाउने"},{"en":"Plumbing and electrical","ne":"प्लम्बिङ र बिजुली"},{"en":"Tiles, paint and fittings","ne":"टायल, रङ र फिटिङ"},{"en":"Final check","ne":"अन्तिम जाँच"}]'::jsonb),
('project_type_interior', 'PROJECT_TYPE', 'INTERIOR', 'Interior', 'भित्री सजावट', 'bed-outline', 30, '[{"en":"Design and drawings","ne":"डिजाइन र नक्सा"},{"en":"Plumbing and electrical","ne":"प्लम्बिङ र बिजुली"},{"en":"Tiles, paint and fittings","ne":"टायल, रङ र फिटिङ"},{"en":"Final check","ne":"अन्तिम जाँच"}]'::jsonb),
('project_type_other', 'PROJECT_TYPE', 'OTHER', 'Something else', 'अन्य', 'ellipsis-horizontal', 40, '[{"en":"Design and drawings","ne":"डिजाइन र नक्सा"},{"en":"Main work","ne":"मुख्य काम"},{"en":"Final check","ne":"अन्तिम जाँच"}]'::jsonb),
('payment_method_cash', 'PAYMENT_METHOD', 'CASH', 'Cash', 'नगद', 'cash-outline', 10, '[]'::jsonb),
('payment_method_esewa', 'PAYMENT_METHOD', 'ESEWA', 'eSewa', 'eSewa', 'phone-portrait-outline', 20, '[]'::jsonb),
('payment_method_khalti', 'PAYMENT_METHOD', 'KHALTI', 'Khalti', 'Khalti', 'wallet-outline', 30, '[]'::jsonb),
('payment_method_bank', 'PAYMENT_METHOD', 'BANK', 'Bank transfer', 'बैंक ट्रान्सफर', 'card-outline', 40, '[]'::jsonb),
('payment_method_other', 'PAYMENT_METHOD', 'OTHER', 'Other', 'अन्य', 'ellipsis-horizontal', 50, '[]'::jsonb);

INSERT INTO "Faq" ("id", "questionEn", "questionNe", "answerEn", "answerNe", "sortOrder") VALUES
('faq_1', 'How do I hire someone?', 'कामदार कसरी बोलाउने?', 'Post a job and compare the quotes you get, or open a worker''s profile and request a booking directly.', 'काम पोस्ट गरेर आएका प्रस्ताव तुलना गर्नुहोस्, वा कामदारको प्रोफाइल खोलेर सिधै बुकिङ अनुरोध पठाउनुहोस्।', 10),
('faq_2', 'How do I pay?', 'भुक्तानी कसरी गर्ने?', 'Pay the worker directly, in cash or by phone. Then open the booking and record it. The worker confirms it and you get a receipt.', 'कामदारलाई नगद वा फोनबाट सिधै तिर्नुहोस्। अनि बुकिङ खोलेर रेकर्ड गर्नुहोस्। कामदारले पुष्टि गरेपछि रसिद पाउनुहुन्छ।', 20),
('faq_3', 'What does Verified mean?', 'प्रमाणित भनेको के हो?', 'Buildom staff have checked the worker''s identity document. Skill verified means their skills were checked too.', 'बिल्डमका कर्मचारीले कामदारको परिचयपत्र जाँच गरेका छन्। सीप प्रमाणित भएमा सीप पनि जाँचिएको हुन्छ।', 30),
('faq_4', 'What if something goes wrong?', 'केही समस्या भए के गर्ने?', 'Open the booking and choose Report a problem. Our team looks at the booking and the messages, and talks to both of you.', 'बुकिङ खोलेर समस्या रिपोर्ट गर्नुहोस् छान्नुहोस्। हाम्रो टोलीले बुकिङ र सन्देश हेरेर दुवैसँग कुरा गर्छ।', 40);

-- Drafts for staff to check before they publish them.
INSERT INTO "Page" ("slug", "titleEn", "titleNe", "bodyEn", "bodyNe", "published", "updatedAt") VALUES
('terms', 'Terms of use', 'प्रयोगका सर्त', '# What Buildom does
Buildom helps customers find workers, contractors, engineers and building material shops. The work contract is between the customer and the worker. The sale is between the buyer and the shop. Buildom is not a party to either.

# Your account
- Give your real name and your own mobile number.
- Keep your password to yourself. You are responsible for what happens on your account.
- We may limit or close accounts that break these terms.

# Workers and shops
- Only offer work you can do and goods you can deliver.
- Documents you upload for checking must be real and belong to you.
- A Verified mark means our staff looked at documents. It is not a guarantee of the quality of any work.

# Prices and payment
- The price is what both sides agreed in the app.
- You can pay each other directly. If paying in the app is available, Buildom receives the money and passes it on.
- Buildom may charge workers and shops a commission.

# If something goes wrong
Use Report a problem on the booking. We look at the booking and its messages and try to help both sides.

# Changes
We may update these terms. The newest version is always here.', '# बिल्डमले के गर्छ
बिल्डमले ग्राहकलाई कामदार, ठेकेदार, इन्जिनियर र निर्माण सामग्री पसल भेट्टाउन मद्दत गर्छ। कामको सम्झौता ग्राहक र कामदारबीच हुन्छ। सामग्रीको किनबेच ग्राहक र पसलबीच हुन्छ। बिल्डम कुनैको पक्ष होइन।

# तपाईंको खाता
- आफ्नै साँचो नाम र मोबाइल नम्बर दिनुहोस्।
- पासवर्ड कसैलाई नदिनुहोस्। खाताबाट हुने कामको जिम्मेवारी तपाईंको हो।
- यी सर्त तोड्ने खाता हामी सीमित वा बन्द गर्न सक्छौं।

# कामदार र पसल
- आफूले गर्न सक्ने काम र पुर्‍याउन सक्ने सामग्री मात्र राख्नुहोस्।
- जाँचका लागि राखेका कागजात साँचो र आफ्नै हुनुपर्छ।
- प्रमाणित चिन्हको अर्थ कर्मचारीले कागजात हेरेका छन्। यो कामको गुणस्तरको ग्यारेन्टी होइन।

# मूल्य र भुक्तानी
- एपमा दुवै पक्षले मानेको मूल्य नै लागू हुन्छ।
- एकअर्कालाई सिधै तिर्न सकिन्छ। एपमै तिर्ने सुविधा भए रकम बिल्डमले लिएर सम्बन्धित व्यक्तिलाई पठाउँछ।
- बिल्डमले कामदार र पसलबाट कमिसन लिन सक्छ।

# केही समस्या भए
बुकिङमा समस्या रिपोर्ट गर्नुहोस् छान्नुहोस्। हामी बुकिङ र सन्देश हेरेर दुवै पक्षलाई मद्दत गर्छौं।

# परिवर्तन
यी सर्त बदलिन सक्छन्। नयाँ संस्करण सधैं यहीं हुन्छ।', false, CURRENT_TIMESTAMP),
('privacy', 'Privacy policy', 'गोपनीयता नीति', '# What we keep
- Your name, mobile number, and email and photo if you add them.
- Jobs, bookings, orders, payments you record, reviews and messages.
- Addresses and locations you give for a job or delivery.
- Identity documents, if you ask to be verified.

# Who sees it
- Your phone number is shown to the other person only after a booking or order is accepted.
- Identity documents are seen only by Buildom staff who check them, and every look is recorded.
- Staff may read booking messages when they handle a problem.
- We do not sell your information.

# Services we use
We use other companies to send texts, emails and notifications, and to take payments in the app. They get only what they need for that.

# Your choices
- You can change your details in Edit profile, and turn email updates off there.
- To delete your account or ask what we keep, contact us from Help and support.', '# हामी के राख्छौं
- तपाईंको नाम, मोबाइल नम्बर, र थप्नुभयो भने इमेल र फोटो।
- काम, बुकिङ, अर्डर, रेकर्ड गरेको भुक्तानी, मूल्याङ्कन र सन्देश।
- काम वा डेलिभरीका लागि दिएको ठेगाना र स्थान।
- प्रमाणीकरणका लागि दिएका परिचय कागजात।

# कसले देख्छ
- बुकिङ वा अर्डर स्वीकार भएपछि मात्र अर्को व्यक्तिले तपाईंको फोन नम्बर देख्छ।
- परिचय कागजात जाँच्ने बिल्डमका कर्मचारीले मात्र हेर्छन्, र हरेक पटक रेकर्ड हुन्छ।
- समस्या समाधान गर्दा कर्मचारीले बुकिङका सन्देश पढ्न सक्छन्।
- हामी तपाईंको जानकारी बेच्दैनौं।

# हामीले प्रयोग गर्ने सेवा
एसएमएस, इमेल, सूचना पठाउन र एपमा भुक्तानी लिन अरू कम्पनीको सेवा प्रयोग हुन्छ। उनीहरूलाई चाहिने जानकारी मात्र दिइन्छ।

# तपाईंको रोजाइ
- प्रोफाइल सम्पादनबाट विवरण बदल्न र इमेल सूचना बन्द गर्न सकिन्छ।
- खाता मेटाउन वा हामीसँग के छ भनेर सोध्न मद्दत र सहयोगबाट सम्पर्क गर्नुहोस्।', false, CURRENT_TIMESTAMP),
('about', 'About Buildom', 'बिल्डमको बारेमा', 'Buildom brings customers, skilled workers, contractors, engineers and building material shops together, so building and fixing is easier for everyone.', 'बिल्डमले ग्राहक, सीपयुक्त कामदार, ठेकेदार, इन्जिनियर र निर्माण सामग्री पसललाई एकै ठाउँमा ल्याउँछ, जसले बनाउने र मर्मत गर्ने काम सजिलो हुन्छ।', false, CURRENT_TIMESTAMP);

INSERT INTO "StaffRole" ("id", "name", "permissions") VALUES
('operations', 'Operations', ARRAY['verify', 'complaints', 'work.view', 'messages.read', 'people.view', 'shops', 'money.view', 'reports', 'audit']);
UPDATE "User" SET "staffRoleId" = 'operations' WHERE "role" = 'OPS';
