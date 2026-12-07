-- 1. Функція та тригер для автоматичного оновлення поля updated_at
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS trigger AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 2. Створення таблиць з обмеженнями цілісності (CONSTRAINTS)
CREATE TABLE IF NOT EXISTS public.users (
    user_id SERIAL PRIMARY KEY,
    login VARCHAR(50) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    CONSTRAINT chk_users_login_not_blank CHECK (length(trim(login)) > 0),
    CONSTRAINT chk_users_password_not_blank CHECK (length(trim(password_hash)) > 0)
);

CREATE TABLE IF NOT EXISTS public.manufacturers (
    manufacturer_id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    country VARCHAR(50),
    website VARCHAR(150),
    description TEXT,
    logo_url VARCHAR(255),
    CONSTRAINT chk_manufacturers_name_not_blank CHECK (length(trim(name)) > 0),
    CONSTRAINT chk_manufacturers_website_format CHECK (
        website IS NULL OR length(trim(website)) = 0 OR website ~* '^https?://'
    )
);

CREATE TABLE IF NOT EXISTS public.memory_types (
    type_id SERIAL PRIMARY KEY,
    type_name VARCHAR(50) NOT NULL UNIQUE,
    default_voltage NUMERIC(3, 2) NOT NULL,
    description TEXT,
    image_url VARCHAR(255),
    CONSTRAINT chk_memory_types_name_not_blank CHECK (length(trim(type_name)) > 0),
    CONSTRAINT chk_memory_types_voltage_range CHECK (default_voltage > 0 AND default_voltage <= 9.99)
);

CREATE TABLE IF NOT EXISTS public.form_factors (
    form_factor_id SERIAL PRIMARY KEY,
    form_factor_name VARCHAR(20) NOT NULL UNIQUE,
    description TEXT,
    image_url VARCHAR(255),
    CONSTRAINT chk_form_factors_name_not_blank CHECK (length(trim(form_factor_name)) > 0)
);

CREATE TABLE IF NOT EXISTS public.feature_definitions (
    feature_id SERIAL PRIMARY KEY,
    feature_name VARCHAR(100) NOT NULL UNIQUE,
    display_type VARCHAR(50) NOT NULL DEFAULT 'text',
    options JSONB,
    CONSTRAINT chk_feature_definitions_name_not_blank CHECK (length(trim(feature_name)) > 0)
);

CREATE TABLE IF NOT EXISTS public.ram_models (
    ram_id SERIAL PRIMARY KEY,
    manufacturer_id INTEGER NOT NULL REFERENCES public.manufacturers(manufacturer_id) ON DELETE CASCADE,
    type_id INTEGER NOT NULL REFERENCES public.memory_types(type_id) ON DELETE CASCADE,
    form_factor_id INTEGER NOT NULL REFERENCES public.form_factors(form_factor_id) ON DELETE CASCADE,
    model_name VARCHAR(255) NOT NULL,
    capacity_gb INTEGER NOT NULL,
    frequency_mhz INTEGER NOT NULL,
    cas_latency INTEGER,
    extra_features JSONB DEFAULT '{}'::jsonb,
    description TEXT,
    image_url VARCHAR(255),
    created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITHOUT TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_ram_models_name_not_blank CHECK (length(trim(model_name)) > 0),
    CONSTRAINT chk_ram_models_capacity_positive CHECK (capacity_gb > 0 AND capacity_gb <= 4096),
    CONSTRAINT chk_ram_models_frequency_positive CHECK (frequency_mhz >= 100 AND frequency_mhz <= 20000),
    CONSTRAINT chk_ram_models_cas_latency_positive CHECK (cas_latency IS NULL OR (cas_latency > 0 AND cas_latency <= 200)),
    CONSTRAINT uq_ram_models_manufacturer_model UNIQUE (manufacturer_id, model_name)
);

-- Тригер для ram_models
DROP TRIGGER IF EXISTS update_ram_models_updated_at ON public.ram_models;
CREATE TRIGGER update_ram_models_updated_at
    BEFORE UPDATE ON public.ram_models
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

-- 3. Наповнення базовими даними
INSERT INTO public.users (user_id, login, password_hash) VALUES
(2, 'bodya', '$2b$10$2dAunb9TjyUsTLSnfRJGROvwAKAqfjmZh0IvVYcfiQIXQ7DSpRZMa'),
(3, '1234', '$2b$10$KRazk/T8SgJ9JflJ4yz2y.r1msH18FOxph6mJmWzGlehloidOKoNa')
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO public.form_factors (form_factor_id, form_factor_name, description, image_url) VALUES
(1, 'DIMM', 'Стандартний формфактор модулів оперативної пам’яті для настільних ПК. Має подовжену плату та 288 контактів для DDR4/DDR5 або 240 контактів для DDR3.', 'https://commons.wikimedia.org/wiki/Special:FilePath/Dimm-ddr.jpg'),
(2, 'SO-DIMM', 'Компактний формфактор модулів оперативної пам’яті для ноутбуків, компактних комп’ютерів та міні-ПК. Має меншу довжину порівняно зі звичайним DIMM.', 'https://commons.wikimedia.org/wiki/Special:FilePath/DDR3_SD-RAM_SO-DIMM.jpg')
ON CONFLICT (form_factor_id) DO NOTHING;

INSERT INTO public.memory_types (type_id, type_name, default_voltage, description, image_url) VALUES
(1, 'DDR3', 1.50, 'DDR3 — стандарт оперативної пам’яті третього покоління. Працює при напрузі 1.5 В, має нижчу пропускну здатність порівняно з DDR4 та DDR5. Використовується у старіших настільних ПК і ноутбуках.', 'https://commons.wikimedia.org/wiki/Special:FilePath/DIMM_DDR3_1600_low_voltage_IMGP6410_wp.jpg'),
(2, 'DDR3L', 1.35, 'DDR3L — енергоефективна версія DDR3 зі зниженою робочою напругою 1.35 В. Переважно застосовується в ноутбуках та системах, де важливе зменшення енергоспоживання.', 'https://commons.wikimedia.org/wiki/Special:FilePath/Samsung-branded_8_GB_DDR3L_laptop_RAM_module_(SO-DIMM)_001.jpg'),
(3, 'DDR4', 1.20, 'DDR4 — четверте покоління стандарту оперативної пам’яті. Працює при стандартній напрузі 1.2 В, забезпечує вищу швидкість передачі даних та енергоефективність порівняно з DDR3.', 'https://commons.wikimedia.org/wiki/Special:FilePath/DDR_4_RAM_SO-DIMM_8GB_by_Samsung-top_front_PNr%C2%B00838.jpg'),
(4, 'DDR5', 1.10, 'DDR5 — п’яте покоління стандарту оперативної пам’яті. Має стандартну напругу 1.1 В, підвищену пропускну здатність, два незалежні 32-бітні канали на модуль та вбудоване керування живленням (PMIC).', 'https://commons.wikimedia.org/wiki/Special:FilePath/Ramaxel_16_GB_DDR5-5600_SO-DIMM_memory_module.jpg')
ON CONFLICT (type_id) DO NOTHING;

INSERT INTO public.manufacturers (manufacturer_id, name, country, website, description, logo_url) VALUES
(1, 'Kingston', 'США', 'https://kingston.com', 'Американська багатонаціональна корпорація, яка розробляє, виробляє та продає флешпам''ять, оперативну пам''ять та інші комп''ютерні компоненти.', 'https://commons.wikimedia.org/wiki/Special:FilePath/Kingston_Technology_Corporation_logo.png'),
(2, 'Samsung', 'Південна Корея', 'https://samsung.com', 'Південнокорейський конгломерат, один із найбільших у світі виробників електроніки, напівпровідникової пам''яті та мікросхем.', 'https://commons.wikimedia.org/wiki/Special:FilePath/Samsung_logo_wordmark.svg'),
(3, 'G.Skill', 'Тайвань', 'https://gskill.com', 'Тайванська компанія-виробник комп''ютерного обладнання, що спеціалізується на високопродуктивній оперативній пам''яті (RAM) та геймерській периферії.', 'https://cdnlogo.com/logos/g/36/gskill.svg'),
(4, 'Apacer', 'Тайвань', 'https://apacer.com', 'Тайванська компанія, яка проектує та постачає на ринок модулі оперативної пам''яті, цифрові накопичувачі та побутову електроніку.', 'https://commons.wikimedia.org/wiki/Special:FilePath/Apacer_Technology_logo.jpg'),
(5, 'Goodram', 'Польща', 'https://www.goodram.com', 'Бренд комп''ютерної пам''яті від польської компанії Wilk Elektronik, під яким випускаються модулі ОЗП, карти пам''яті та SSD.', 'https://commons.wikimedia.org/wiki/Special:FilePath/Goodram_logo.svg'),
(6, 'Patriot', 'США', 'https://patriotmemory.com', 'Американський розробник і виробник флешпам''яті, оперативної пам''яті (RAM), твердотільних накопичувачів та ігрових аксесуарів.', 'https://commons.wikimedia.org/wiki/Special:FilePath/Patriot_Memory_logo.svg'),
(9, 'HP', 'США', 'https://hp.com', 'Американська технологічна компанія, один із найбільших у світі постачальників апаратного та програмного забезпечення і комп''ютерів.', 'https://commons.wikimedia.org/wiki/Special:FilePath/HP_logo_2025.svg'),
(10, 'SK Hynix', 'Південна Корея', 'https://skhynix.com', 'Південнокорейський постачальник напівпровідникової пам''яті, що спеціалізується на чіпах динамічної оперативної пам''яті (DRAM) та флешпам''яті.', 'https://commons.wikimedia.org/wiki/Special:FilePath/SK_Hynix.svg'),
(11, 'Hynix', 'Південна Корея', 'https://skhynix.com', 'Історичний бренд компанії Hynix Semiconductor до її поглинання конгломератом SK Group у 2012 році. Наразі працює як SK Hynix.', 'https://commons.wikimedia.org/wiki/Special:FilePath/Hynix-Logo.svg'),
(12, 'Crucial', 'США', 'https://crucial.com', 'Світовий бренд комп''ютерної пам''яті та накопичувачів, який належить американському напівпровідниковому гіганту Micron Technology.', 'https://commons.wikimedia.org/wiki/Special:FilePath/Crucial_Logo.png'),
(13, 'Team', 'Тайвань', 'https://teamgroupinc.com', 'Team Group Inc. — тайванський виробник комп''ютерного заліза, модулів оперативної пам''яті, SSD та USB-флешок.', 'https://commons.wikimedia.org/wiki/Special:FilePath/Team_Group_LOGO.png'),
(14, 'Corsair', 'США', 'https://corsair.com', 'Американський виробник ігрової периферії та комп''ютерного заліза, відомий своєю швидкісною оперативною пам''яттю, блоками живлення та системами охолодження.', 'https://commons.wikimedia.org/wiki/Special:FilePath/Corsair.svg')
ON CONFLICT (manufacturer_id) DO NOTHING;

INSERT INTO public.feature_definitions (feature_id, feature_name, display_type, options) VALUES
(1, 'Радіатор', 'boolean', NULL),
(2, 'RGB підсвічування', 'boolean', NULL),
(3, 'Профілі розгону', 'multiselect', '["XMP 2.0", "XMP 3.0", "AMD EXPO"]'::jsonb)
ON CONFLICT (feature_id) DO NOTHING;

INSERT INTO public.ram_models (ram_id, manufacturer_id, type_id, form_factor_id, model_name, capacity_gb, frequency_mhz, cas_latency, extra_features, description, image_url) VALUES
(1, 1, 3, 1, 'Kingston Fury DDR4-3200 32768 MB PC4-25600 (Kit of 2x16384) Beast Black (KF432C16BB1K2/32)', 32, 3200, 16, '{"Радіатор": true}'::jsonb, NULL, '/uploads/images/img-1793218888629-7815.jpg'),
(2, 1, 4, 1, 'Оперативна памʼять Kingston FURY DDR5-6000 32768MB PC5-48000 (Kit of 2x16384) Beast Black (KF560C36BBE2K2-32)', 32, 6000, 36, '{"Радіатор": true}'::jsonb, NULL, '/uploads/images/img-1793218889018-1860.jpg'),
(3, 1, 3, 1, 'Оперативна пам’ять Kingston Fury DDR4-3200 16384MB PC4-25600 (Kit of 2x8192) Beast Black (KF432C16BBK2/16)', 16, 3200, 16, '{"Радіатор": true}'::jsonb, NULL, '/uploads/images/img-1793218889368-3399.jpg'),
(4, 1, 3, 1, 'Оперативна памʼять Kingston Fury DDR4-3600 32768 MB PC4-28800 (Kit of 2x16384) Beast Black (KF436C18BBK2/32)', 32, 3600, 18, '{"Радіатор": true}'::jsonb, NULL, '/uploads/images/img-1793218889733-4126.jpg'),
(5, 1, 4, 1, 'Kingston FURY DDR5-5600 32768MB PC5-44800 (Kit of 2x16384) Beast AM5 Black (KF556C36BBEK2-32)', 32, 5600, 36, '{"Радіатор": true}'::jsonb, NULL, '/uploads/images/img-1793218890089-2310.jpg'),
(6, 1, 3, 2, 'Kingston Fury SODIMM DDR4-3200 32768 MB PC4-25600 (Kit of 2x16384) Impact Black (KF432S20IBK2/32)', 32, 3200, 20, '{}'::jsonb, NULL, '/uploads/images/img-1793218890443-4752.jpg'),
(7, 2, 3, 2, 'Samsung 16GB DDR4 2666MHz SO-DIMM , Non-ECC, Unbuffered, 1.2V (M471A2K43DB1-CTD)', 16, 2666, 19, '{}'::jsonb, NULL, '/uploads/images/img-1793218890808-4773.jpg'),
(8, 1, 3, 1, 'Оперативна памʼять Kingston Fury DDR4-3200 8192 MB PC4-25600 Beast Black (KF432C16BB/8)', 8, 3200, 16, '{"Радіатор": true}'::jsonb, NULL, '/uploads/images/img-1793218891163-8139.jpg'),
(9, 3, 3, 1, 'Оперативна памʼять G.Skill DDR4-3200 16384MB PC4-17000 (Kit of 2x8192) Aegis (F4-3200C16D-16GIS)', 16, 3200, 16, '{}'::jsonb, NULL, '/uploads/images/img-1793218891512-7480.jpg'),
(10, 3, 3, 1, 'Оперативна памʼять G.Skill DDR4-3600 16384MB PC4-28800 (Kit of 2x8192) Ripjaws V (F4-3600C18D-16GVK)', 16, 3600, 18, '{"Радіатор": true}'::jsonb, NULL, '/uploads/images/img-1793218891874-1924.jpg'),
(11, 4, 4, 1, 'Оперативна памʼять Apacer DDR5-5200 32768MB PC5-41600 (Kit of 2x16384) NOX (AH5U32G52C522MBAA-2)', 32, 5200, 52, '{"Радіатор": true}'::jsonb, NULL, '/uploads/images/img-1793218892234-4234.jpg'),
(12, 5, 4, 1, 'Goodram DDR5-6000 32768MB PC5-48000 (Kit of 2x16384) IRDM Black (IR-6000D564L30S/32GDC)', 32, 6000, 30, '{"Радіатор": true}'::jsonb, NULL, '/uploads/images/img-1793218892591-7649.jpg'),
(13, 1, 4, 1, 'Оперативна памʼять Kingston FURY DDR5-5600 32768MB PC5-44800 (Kit of 2x16384) Beast RGB AM5 Black (KF556C36BBEAK2-32)', 32, 5600, 36, '{"Радіатор": true, "RGB підсвічування": true}'::jsonb, NULL, '/uploads/images/img-1793218892940-3027.jpg'),
(14, 2, 2, 2, 'Samsung 8GB DDR3L SO-DIMM 1600MHz CL11 1.35V (M471B1G73DB0-YK0) — оперативна пам''ять', 8, 1600, 11, '{}'::jsonb, NULL, '/uploads/images/img-1793218893289-7868.jpg'),
(15, 1, 4, 1, 'Kingston Fury Beast DDR5-6000 16384MB PC5-48000 (Kit of 2x8192) Black (KF560C30BBEK2-16)', 16, 6000, 30, '{"Радіатор": true}'::jsonb, NULL, '/uploads/images/img-1793218893645-8554.jpg'),
(16, 1, 4, 1, 'Kingston Fury Beast DDR5-6000 RGB 32768MB PC5-48000 (Kit of 2x16384) Black (KF560C36BBE2AK2-32)', 32, 6000, 36, '{"Радіатор": true, "RGB підсвічування": true}'::jsonb, NULL, '/uploads/images/img-1793218893996-6526.jpg'),
(17, 1, 4, 1, 'Kingston Fury DDR5-5600 16384MB PC5-44800 Beast Black (KF556C40BB-16)', 16, 5600, 40, '{"Радіатор": true}'::jsonb, NULL, '/uploads/images/img-1793218894346-3228.jpg'),
(18, 6, 3, 1, 'Patriot DDR4-3200 8192MB PC4-25600 Signature Line (PSD48G320081)', 8, 3200, NULL, '{}'::jsonb, NULL, '/uploads/images/img-1793218894694-3548.jpg'),
(19, 1, 3, 2, 'Оперативна памʼять Kingston Fury SODIMM DDR4-3200 16384 MB PC4-25600 Impact Black (KF432S20IB/16)', 16, 3200, 20, '{}'::jsonb, NULL, '/uploads/images/img-1793218895045-5869.jpg'),
(20, 1, 4, 2, 'Оперативна памʼять Kingston Kingston Fury SODIMM DDR5-4800 32768MB PC5-38400 (Kit of 2x16384) Impact Black (KF548S38IBK2-32)', 32, 4800, 38, '{}'::jsonb, NULL, '/uploads/images/img-1793218895401-5980.jpg'),
(21, 2, 3, 2, 'Samsung 16 GB SO-DIMM DDR4 3200 MHz (M471A2K43DB1-CWE)', 16, 3200, 22, '{}'::jsonb, NULL, '/uploads/images/img-1793218895755-3056.jpg'),
(22, 3, 3, 1, 'Оперативна памʼять G.Skill DDR4-3200 16384MB PC4-25600 (Kit of 2x8192) Ripjaws V (F4-3200C16D-16GVKB)', 16, 3200, 16, '{"Радіатор": true}'::jsonb, NULL, '/uploads/images/img-1793218896116-4735.jpg'),
(23, 1, 4, 1, 'Kingston Fury Beast DDR5-6000 32768MB PC5-48000 (Kit of 2x16384) Black (KF560C30BBEK2-32)', 32, 6000, 30, '{"Радіатор": true}'::jsonb, NULL, '/uploads/images/img-1793218896490-7121.jpg'),
(24, 1, 3, 1, 'Оперативна памʼять Kingston Fury DDR4-3200 16384 MB PC4-25600 Beast Black (KF432C16BB1/16)', 16, 3200, 16, '{"Радіатор": true}'::jsonb, NULL, '/uploads/images/img-1793218896843-1933.jpg'),
(25, 1, 3, 1, 'Kingston Fury DDR4-3200 32768 MB PC4-25600 (Kit of 2x16384) Beast Black (KF432C16BBK2/32)', 32, 3200, 16, '{"Радіатор": true}'::jsonb, NULL, '/uploads/images/img-1793218897191-4118.jpg'),
(29, 2, 3, 2, 'Пам''ять Samsung 16 GB SO-DIMM DDR4 3200 MHz (M471A2K43DB1-CWE)', 16, 3200, NULL, '{}'::jsonb, NULL, '/uploads/images/img-1793218898615-9143.jpg'),
(31, 2, 3, 2, 'Пам''ять Samsung 8GB SO-DIMM DDR4 3200 MHz (M471A1K43EB1-CWE)', 8, 3200, 22, '{}'::jsonb, NULL, '/uploads/images/img-1793218899336-5132.jpg'),
(32, 1, 4, 2, 'SoDIMM DDR5 16GB 4800 MHz FURY Impact Kingston Fury (ex.HyperX) (KF548S38IB-16)', 16, 4800, 38, '{}'::jsonb, NULL, '/uploads/images/img-1793218899700-5259.jpg'),
(33, 1, 3, 2, 'Пам''ять Kingston 16 GB SO-DIMM DDR4 3200 MHz (KVR32S22S8/16)', 16, 3200, NULL, '{}'::jsonb, NULL, '/uploads/images/img-1793218900053-5921.jpg'),
(34, 12, 4, 2, 'Crucial SODIMM DDR5-5600 16384MB PC5-44800 (CT16G56C46S5)', 16, 5600, 46, '{}'::jsonb, NULL, '/uploads/images/img-1793218900414-3474.png'),
(35, 10, 3, 2, 'SK Hynix 8GB DDR4 2400MHz SODIMM , Non-ECC, Unbuffered, 1.2V (HMA81GS6AFR8N-UH)', 8, 2400, 17, '{}'::jsonb, NULL, '/uploads/images/img-1793218900785-3221.jpg'),
(36, 2, 3, 2, 'Samsung SODIMM DDR4 16Gb 2666MHz PC4-21300 (M471A2K43CB1-CTD)', 16, 2666, NULL, '{}'::jsonb, NULL, '/uploads/images/img-1793218901141-8881.png'),
(39, 1, 4, 1, 'Kingston Fury DDR5-5600 16384MB PC5-44800 (Kit of 2x8192) Beast AM5 Black (KF556C36BBEK2-16)', 16, 5600, 36, '{"Радіатор": true}'::jsonb, NULL, '/uploads/images/img-1793218902236-8269.jpg'),
(40, 1, 4, 2, 'Оперативна памʼять Kingston Fury SODIMM DDR5-5600 16384MB PC5-44800 Impact 1Rx8 Black (KF556S40IB-16)', 16, 5600, 40, '{}'::jsonb, NULL, '/uploads/images/img-1793218902590-3203.jpg'),
(41, 1, 3, 1, 'Оперативна памʼять Kingston Fury DDR4-3600 65536 MB PC4-28800 (Kit of 2x32768) Beast Black (KF436C18BBK2/64)', 64, 3600, 18, '{"Радіатор": true}'::jsonb, NULL, '/uploads/images/img-1793218902945-9839.jpg'),
(42, 2, 3, 2, 'RAM Samsung 8GB DDR4 2400MHz SODIMM , Non-ECC, PC4-19200, CL17, 1.2V (M471A1K43CB1-CRC)', 8, 2400, 17, '{}'::jsonb, NULL, '/uploads/images/img-1793218903305-5736.jpg'),
(43, 2, 3, 2, 'Пам''ять Samsung 8GB SO-DIMM DDR4 2400 MHz (M471A1K43CB1-CRC) OEM', 8, 2400, 17, '{}'::jsonb, NULL, '/uploads/images/img-1793218903667-1644.png'),
(45, 1, 4, 1, 'Оперативна памʼять Kingston Fury DDR5-5200 16384MB PC5-41600 (Kit of 2x8192) Beast Black (KF552C40BBK2-16)', 16, 5200, 40, '{"Радіатор": true}'::jsonb, NULL, '/uploads/images/img-1793218904415-9067.jpg'),
(46, 3, 3, 1, 'Оперативна пам’ять G.Skill DDR4-3200 32768MB PC4-25600 (Kit of 2x16384) Aegis (F4-3200C16D-32GIS)', 32, 3200, 16, '{}'::jsonb, NULL, '/uploads/images/img-1793218904768-1066.jpg'),
(47, 1, 4, 1, 'Kingston Fury Beast DDR5-6000 16384MB PC5-48000 Black (KF560C30BBE-16)', 16, 6000, 30, '{"Радіатор": true}'::jsonb, NULL, '/uploads/images/img-1793218905125-8316.jpg'),
(48, 9, 3, 2, 'HP SODIMM DDR4 16Gb 3200MHz PC4-25600 (L71647-001)', 16, 3200, NULL, '{}'::jsonb, NULL, '/uploads/images/img-1793218905473-5808.png'),
(49, 2, 3, 2, 'RAM Samsung 16GB DDR4 3200MHz SODIMM , Non-ECC, Unbuffered, CL22, 1.2V (M471A2G43AB2-CWE)', 16, 3200, 22, '{}'::jsonb, NULL, '/uploads/images/img-1793218905843-5020.jpg'),
(50, 1, 4, 2, 'Модуль пам`ятi SO-DIMM DDR5 2x32GB/5600 Kingston Fury Impact (KF556S40IBK2-64)', 32, 2666, NULL, '{}'::jsonb, NULL, '/uploads/images/img-1793218906215-2616.jpg'),
(51, 1, 4, 2, 'Оперативна памʼять Kingston Fury SODIMM DDR5-5600 32768MB PC5-44800 (Kit of 2x16384) Impact 1Rx8 Black (KF556S40IBK2-32)', 32, 5600, 40, '{}'::jsonb, NULL, '/uploads/images/img-1793218906580-9034.jpg'),
(52, 1, 4, 1, 'Kingston Fury DDR5 16Gb (2x8) Beast 5600MHz (KF556C40BBK2-16)', 16, 5600, 40, '{"Радіатор": true}'::jsonb, NULL, '/uploads/images/img-1793218906945-7891.jpg'),
(53, 11, 3, 2, 'SO-DIMM DDR4 8GB HYNIX ORIGINAL 2400 MHz, CL17, 1.2 V (HMA81GS6AFR8N-UH)', 8, 2400, 17, '{}'::jsonb, NULL, '/uploads/images/img-1793218907299-5492.jpg'),
(54, 2, 3, 2, 'Оперативна пам''ять Samsung DDR4 16GB 2666MHz SO-DIMM 2Rx8 PC4-2666V (M471A2K43DB1-CTD)', 16, 2666, 19, '{}'::jsonb, NULL, '/uploads/images/img-1793218907660-1284.jpg'),
(55, 1, 3, 2, 'Оперативна памʼять Kingston SODIMM DDR4-3200 8192 MB PC4-25600 (KVR32S22S8/8)', 8, 3200, NULL, '{}'::jsonb, NULL, '/uploads/images/img-1793218908027-3918.jpg'),
(56, 2, 2, 2, 'Samsung DDR3L 8GB 1600MHz SO-DIMM (M471B1G73QH0-YK0)', 8, 1600, NULL, '{}'::jsonb, NULL, '/uploads/images/img-1793218908383-5199.jpg'),
(58, 2, 3, 2, 'Оперативна пам''ять Samsung DDR4 16GB 3200MHz SO-DIMM 1Rx8 PC4-3200AA (M471A2G43AB2-CWE)', 16, 3200, 22, '{}'::jsonb, NULL, '/uploads/images/img-1793218909105-7667.jpg'),
(59, 3, 3, 1, 'DDR4 8 Gb (3200 MHz) G.SKILL Aegis (F4-3200C16S-8GIS)', 8, 3200, 16, '{}'::jsonb, NULL, '/uploads/images/img-1793218909462-6043.jpg'),
(60, 1, 4, 1, 'Kingston Fury Beast DDR5-6000 RGB 32768MB PC5-48000 (Kit of 2x16384) Black (KF560C30BBAK2-32)', 32, 6000, 30, '{"Радіатор": true, "RGB підсвічування": true}'::jsonb, NULL, '/uploads/images/img-1793218909812-5815.jpg'),
(61, 1, 3, 1, 'Оперативна памʼять Kingston DDR4-3200 16384MB PC4-25600 (KVR32N22D8/16)', 16, 3200, NULL, '{}'::jsonb, NULL, '/uploads/images/img-1793218910162-5724.jpg'),
(62, 13, 3, 1, 'Оперативна памʼять Team Elite DDR4-3200 8192MB PC4-25600 (TED48G3200C2201)', 8, 3200, 22, '{}'::jsonb, NULL, '/uploads/images/img-1793218910513-9075.jpg'),
(63, 3, 3, 1, 'DDR4 G.Skill Trident Z RGB 2x16GB 3600 MHz (F4-3600C18D-32GTZR) [102453]', 16, 3600, 18, '{"Радіатор": true, "RGB підсвічування": true}'::jsonb, NULL, '/uploads/images/img-1793218910865-6341.jpg'),
(64, 3, 3, 1, 'Оперативна пам’ять G.Skill DDR4-3200 16384MB PC4-17000 Aegis (F4-3200C16S-16GIS)', 16, 3200, 16, '{}'::jsonb, NULL, '/uploads/images/img-1793218911226-3130.jpg'),
(66, 11, 3, 2, 'Hynix SODIMM DDR4 16Gb 2666MHz PC4-21300 (HMA82GS6JJR8N-VK)', 16, 2666, 19, '{}'::jsonb, NULL, '/uploads/images/img-1793218911933-3258.png'),
(67, 2, 3, 2, 'Пам''ять Samsung 16 GB SO-DIMM DDR4 3200 MHz (M471A2K43EB1-CWE)', 16, 3200, 22, '{}'::jsonb, NULL, '/uploads/images/img-1793218912303-1900.jpg'),
(68, 1, 4, 2, 'Оперативна памʼять Kingston SODIMM DDR5-5600 32768MB PC5-44800 ValueRAM (KVR56S46BD8-32)', 32, 5600, 46, '{}'::jsonb, 'Модуль оперативної пам''яті Kingston ValueRAM формату SO-DIMM стандарту DDR5 обсягом 32 ГБ розроблений для ноутбуків, моноблоків та компактних ПК (NUC). Працює на ефективній тактовій частоті 5600 МГц (пропускна здатність PC5-44800) з таймінгами CL46 за стандартної напруги 1.1 В. Модель побудована за архітектурою 2Rx8 (дворангова організація, 16 чіпів по 2 ГБ), підтримує інтегровану схему корекції помилок на кристалі (On-Die ECC) та вбудований контролер живлення (PMIC), що забезпечує стабільність, енергоефективність і надійність при високих навантаженнях.', '/uploads/images/img-1793218912661-9687.jpg')
ON CONFLICT (ram_id) DO NOTHING;

-- 4. Синхронізація лічильників (Sequences) після вставки з явними ID
SELECT setval('public.users_user_id_seq', COALESCE((SELECT MAX(user_id) FROM public.users), 1), true);
SELECT setval('public.form_factors_form_factor_id_seq', COALESCE((SELECT MAX(form_factor_id) FROM public.form_factors), 1), true);
SELECT setval('public.memory_types_type_id_seq', COALESCE((SELECT MAX(type_id) FROM public.memory_types), 1), true);
SELECT setval('public.manufacturers_manufacturer_id_seq', COALESCE((SELECT MAX(manufacturer_id) FROM public.manufacturers), 1), true);
SELECT setval('public.feature_definitions_feature_id_seq', COALESCE((SELECT MAX(feature_id) FROM public.feature_definitions), 1), true);
SELECT setval('public.ram_models_ram_id_seq', COALESCE((SELECT MAX(ram_id) FROM public.ram_models), 1), true);
