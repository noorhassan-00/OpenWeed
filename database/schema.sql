-- MySQL dump 10.13  Distrib 8.4.11, for macos15 (x86_64)
--
-- Host: localhost    Database: openweed_db
-- ------------------------------------------------------
-- Server version	8.4.11

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `contacts`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `contacts` (
  `contact_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `contact_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `contact_type` enum('supplier','buyer','commission_agent','landlord','market','ginning_factory','sugar_mill','other') COLLATE utf8mb4_unicode_ci NOT NULL,
  `business_name` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `phone` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `address` text COLLATE utf8mb4_unicode_ci,
  `notes` text COLLATE utf8mb4_unicode_ci,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`contact_id`),
  KEY `idx_contact_user` (`user_id`,`contact_type`),
  CONSTRAINT `contacts_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `crop_seasons`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `crop_seasons` (
  `season_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `plot_id` bigint unsigned NOT NULL,
  `crop_id` bigint unsigned NOT NULL,
  `season_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `cultivated_area_acres` decimal(12,6) NOT NULL,
  `sowing_date` date DEFAULT NULL,
  `expected_harvest_date` date DEFAULT NULL,
  `actual_harvest_date` date DEFAULT NULL,
  `status` enum('planned','growing','harvested','cancelled') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'planned',
  `notes` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`season_id`),
  KEY `crop_id` (`crop_id`),
  KEY `idx_season_status` (`plot_id`,`status`),
  KEY `idx_season_dates` (`sowing_date`,`expected_harvest_date`),
  CONSTRAINT `crop_seasons_ibfk_1` FOREIGN KEY (`plot_id`) REFERENCES `plots` (`plot_id`) ON DELETE RESTRICT,
  CONSTRAINT `crop_seasons_ibfk_2` FOREIGN KEY (`crop_id`) REFERENCES `crops` (`crop_id`) ON DELETE RESTRICT,
  CONSTRAINT `crop_seasons_chk_1` CHECK ((`cultivated_area_acres` > 0)),
  CONSTRAINT `crop_seasons_chk_2` CHECK (((`expected_harvest_date` is null) or (`sowing_date` is null) or (`expected_harvest_date` >= `sowing_date`))),
  CONSTRAINT `crop_seasons_chk_3` CHECK (((`actual_harvest_date` is null) or (`sowing_date` is null) or (`actual_harvest_date` >= `sowing_date`)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `crops`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `crops` (
  `crop_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `crop_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `scientific_name` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`crop_id`),
  UNIQUE KEY `crop_name` (`crop_name`)
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `detections`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `detections` (
  `detection_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `scan_id` bigint unsigned NOT NULL,
  `detection_number` int unsigned NOT NULL,
  `plant_class` enum('cotton','weed','objects','conflict') COLLATE utf8mb4_unicode_ci NOT NULL,
  `common_name` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `scientific_name` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `detection_confidence` decimal(5,2) NOT NULL,
  `growth_stage` enum('Seedling','Vegetative','Reproductive') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `growth_confidence` decimal(5,2) DEFAULT NULL,
  `identification_status` enum('identified','unknown','conflict','object') COLLATE utf8mb4_unicode_ci NOT NULL,
  `box_x1` int unsigned NOT NULL,
  `box_y1` int unsigned NOT NULL,
  `box_x2` int unsigned NOT NULL,
  `box_y2` int unsigned NOT NULL,
  `track_id` bigint unsigned DEFAULT NULL,
  PRIMARY KEY (`detection_id`),
  UNIQUE KEY `scan_id` (`scan_id`,`detection_number`),
  KEY `idx_detection_species` (`scientific_name`),
  KEY `idx_detection_class` (`plant_class`,`identification_status`),
  KEY `idx_detection_growth` (`growth_stage`),
  CONSTRAINT `detections_ibfk_1` FOREIGN KEY (`scan_id`) REFERENCES `scans` (`scan_id`) ON DELETE RESTRICT,
  CONSTRAINT `detections_chk_1` CHECK ((`detection_confidence` between 0 and 100)),
  CONSTRAINT `detections_chk_2` CHECK (((`growth_confidence` is null) or (`growth_confidence` between 0 and 100))),
  CONSTRAINT `detections_chk_3` CHECK ((`box_x2` > `box_x1`)),
  CONSTRAINT `detections_chk_4` CHECK ((`box_y2` > `box_y1`))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `expense_categories`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `expense_categories` (
  `category_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `category_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`category_id`),
  UNIQUE KEY `category_name` (`category_name`)
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `expense_items`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `expense_items` (
  `item_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `category_id` bigint unsigned NOT NULL,
  `item_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `default_unit` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`item_id`),
  UNIQUE KEY `category_id` (`category_id`,`item_name`),
  UNIQUE KEY `category_id_2` (`category_id`,`item_id`),
  CONSTRAINT `expense_items_ibfk_1` FOREIGN KEY (`category_id`) REFERENCES `expense_categories` (`category_id`) ON DELETE RESTRICT
) ENGINE=InnoDB AUTO_INCREMENT=64 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Temporary view structure for view `expense_payment_balances`
--

SET @saved_cs_client     = @@character_set_client;
/*!50503 SET character_set_client = utf8mb4 */;
/*!50001 CREATE VIEW `expense_payment_balances` AS SELECT 
 1 AS `expense_id`,
 1 AS `user_id`,
 1 AS `farm_id`,
 1 AS `contact_id`,
 1 AS `expense_date`,
 1 AS `payment_due_date`,
 1 AS `description`,
 1 AS `total_amount`,
 1 AS `amount_paid`,
 1 AS `outstanding_amount`*/;
SET character_set_client = @saved_cs_client;

--
-- Table structure for table `expenses`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `expenses` (
  `expense_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `expense_uuid` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `user_id` bigint unsigned NOT NULL,
  `farm_id` bigint unsigned NOT NULL,
  `plot_id` bigint unsigned DEFAULT NULL,
  `season_id` bigint unsigned DEFAULT NULL,
  `category_id` bigint unsigned NOT NULL,
  `item_id` bigint unsigned DEFAULT NULL,
  `contact_id` bigint unsigned DEFAULT NULL,
  `treatment_id` bigint unsigned DEFAULT NULL,
  `expense_date` date NOT NULL,
  `description` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `quantity` decimal(12,3) NOT NULL DEFAULT '1.000',
  `unit` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'item',
  `unit_price` decimal(12,4) NOT NULL,
  `total_amount` decimal(20,2) GENERATED ALWAYS AS (round((`quantity` * `unit_price`),2)) STORED,
  `accounting_type` enum('direct_expense','inventory_purchase','capital_asset') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'direct_expense',
  `payment_due_date` date DEFAULT NULL,
  `receipt_path` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` enum('active','voided') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
  `notes` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`expense_id`),
  UNIQUE KEY `expense_uuid` (`expense_uuid`),
  UNIQUE KEY `treatment_id` (`treatment_id`),
  KEY `farm_id` (`farm_id`),
  KEY `category_id` (`category_id`,`item_id`),
  KEY `contact_id` (`contact_id`),
  KEY `idx_expense_user_date` (`user_id`,`expense_date`),
  KEY `idx_expense_plot_date` (`plot_id`,`expense_date`),
  KEY `idx_expense_season` (`season_id`),
  KEY `idx_expense_category` (`category_id`,`expense_date`),
  CONSTRAINT `expenses_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE RESTRICT,
  CONSTRAINT `expenses_ibfk_2` FOREIGN KEY (`farm_id`) REFERENCES `farms` (`farm_id`) ON DELETE RESTRICT,
  CONSTRAINT `expenses_ibfk_3` FOREIGN KEY (`plot_id`) REFERENCES `plots` (`plot_id`) ON DELETE RESTRICT,
  CONSTRAINT `expenses_ibfk_4` FOREIGN KEY (`season_id`) REFERENCES `crop_seasons` (`season_id`) ON DELETE RESTRICT,
  CONSTRAINT `expenses_ibfk_5` FOREIGN KEY (`category_id`) REFERENCES `expense_categories` (`category_id`) ON DELETE RESTRICT,
  CONSTRAINT `expenses_ibfk_6` FOREIGN KEY (`category_id`, `item_id`) REFERENCES `expense_items` (`category_id`, `item_id`) ON DELETE RESTRICT,
  CONSTRAINT `expenses_ibfk_7` FOREIGN KEY (`contact_id`) REFERENCES `contacts` (`contact_id`) ON DELETE RESTRICT,
  CONSTRAINT `expenses_ibfk_8` FOREIGN KEY (`treatment_id`) REFERENCES `treatments` (`treatment_id`) ON DELETE RESTRICT,
  CONSTRAINT `expenses_chk_1` CHECK ((`quantity` > 0)),
  CONSTRAINT `expenses_chk_2` CHECK ((`unit_price` >= 0)),
  CONSTRAINT `expenses_chk_3` CHECK (((`payment_due_date` is null) or (`payment_due_date` >= `expense_date`)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `farms`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `farms` (
  `farm_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `farm_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `village` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `district` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `province` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `notes` text COLLATE utf8mb4_unicode_ci,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`farm_id`),
  KEY `user_id` (`user_id`),
  CONSTRAINT `farms_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Temporary view structure for view `financial_ledger`
--

SET @saved_cs_client     = @@character_set_client;
/*!50503 SET character_set_client = utf8mb4 */;
/*!50001 CREATE VIEW `financial_ledger` AS SELECT 
 1 AS `source_type`,
 1 AS `source_id`,
 1 AS `user_id`,
 1 AS `farm_id`,
 1 AS `contact_id`,
 1 AS `transaction_date`,
 1 AS `due_date`,
 1 AS `balance_type`,
 1 AS `original_amount`,
 1 AS `settled_amount`,
 1 AS `outstanding_amount`*/;
SET character_set_client = @saved_cs_client;

--
-- Temporary view structure for view `inventory_balances`
--

SET @saved_cs_client     = @@character_set_client;
/*!50503 SET character_set_client = utf8mb4 */;
/*!50001 CREATE VIEW `inventory_balances` AS SELECT 
 1 AS `inventory_id`,
 1 AS `farm_id`,
 1 AS `item_name`,
 1 AS `inventory_type`,
 1 AS `category`,
 1 AS `base_unit`,
 1 AS `minimum_stock`,
 1 AS `current_stock`*/;
SET character_set_client = @saved_cs_client;

--
-- Table structure for table `inventory_items`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `inventory_items` (
  `inventory_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `farm_id` bigint unsigned NOT NULL,
  `expense_item_id` bigint unsigned DEFAULT NULL,
  `crop_id` bigint unsigned DEFAULT NULL,
  `item_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `inventory_type` enum('supply','harvested_crop') COLLATE utf8mb4_unicode_ci NOT NULL,
  `category` enum('seeds','fertilizers','herbicides','pesticides','fuel','equipment','packaging','harvested_crop','other') COLLATE utf8mb4_unicode_ci NOT NULL,
  `base_unit` enum('kg','litre','piece') COLLATE utf8mb4_unicode_ci NOT NULL,
  `minimum_stock` decimal(15,3) NOT NULL DEFAULT '0.000',
  `storage_location` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `notes` text COLLATE utf8mb4_unicode_ci,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`inventory_id`),
  UNIQUE KEY `farm_id` (`farm_id`,`item_name`),
  KEY `expense_item_id` (`expense_item_id`),
  KEY `crop_id` (`crop_id`),
  KEY `idx_inventory_farm_type` (`farm_id`,`inventory_type`),
  CONSTRAINT `inventory_items_ibfk_1` FOREIGN KEY (`farm_id`) REFERENCES `farms` (`farm_id`) ON DELETE RESTRICT,
  CONSTRAINT `inventory_items_ibfk_2` FOREIGN KEY (`expense_item_id`) REFERENCES `expense_items` (`item_id`) ON DELETE RESTRICT,
  CONSTRAINT `inventory_items_ibfk_3` FOREIGN KEY (`crop_id`) REFERENCES `crops` (`crop_id`) ON DELETE RESTRICT,
  CONSTRAINT `inventory_items_chk_1` CHECK ((`minimum_stock` >= 0)),
  CONSTRAINT `inventory_items_chk_2` CHECK (((`inventory_type` <> _utf8mb4'harvested_crop') or ((`crop_id` is not null) and (`base_unit` = _utf8mb4'kg') and (`category` = _utf8mb4'harvested_crop')))),
  CONSTRAINT `inventory_items_chk_3` CHECK (((`inventory_type` <> _utf8mb4'supply') or (`category` <> _utf8mb4'harvested_crop')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `leases`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `leases` (
  `lease_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `plot_id` bigint unsigned NOT NULL,
  `landlord_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `landlord_phone` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `start_date` date NOT NULL,
  `end_date` date NOT NULL,
  `lease_amount` decimal(15,2) NOT NULL,
  `payment_due_date` date DEFAULT NULL,
  `notes` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`lease_id`),
  KEY `plot_id` (`plot_id`),
  CONSTRAINT `leases_ibfk_1` FOREIGN KEY (`plot_id`) REFERENCES `plots` (`plot_id`) ON DELETE RESTRICT,
  CONSTRAINT `leases_chk_1` CHECK ((`lease_amount` >= 0)),
  CONSTRAINT `leases_chk_2` CHECK ((`end_date` >= `start_date`))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Temporary view structure for view `ledger_payment_status`
--

SET @saved_cs_client     = @@character_set_client;
/*!50503 SET character_set_client = utf8mb4 */;
/*!50001 CREATE VIEW `ledger_payment_status` AS SELECT 
 1 AS `source_type`,
 1 AS `source_id`,
 1 AS `user_id`,
 1 AS `farm_id`,
 1 AS `contact_id`,
 1 AS `transaction_date`,
 1 AS `due_date`,
 1 AS `balance_type`,
 1 AS `original_amount`,
 1 AS `settled_amount`,
 1 AS `outstanding_amount`,
 1 AS `payment_status`*/;
SET character_set_client = @saved_cs_client;

--
-- Temporary view structure for view `loan_payment_balances`
--

SET @saved_cs_client     = @@character_set_client;
/*!50503 SET character_set_client = utf8mb4 */;
/*!50001 CREATE VIEW `loan_payment_balances` AS SELECT 
 1 AS `loan_id`,
 1 AS `loan_uuid`,
 1 AS `user_id`,
 1 AS `farm_id`,
 1 AS `contact_id`,
 1 AS `loan_type`,
 1 AS `principal_amount`,
 1 AS `loan_date`,
 1 AS `due_date`,
 1 AS `purpose`,
 1 AS `status`,
 1 AS `notes`,
 1 AS `created_at`,
 1 AS `updated_at`,
 1 AS `repaid_amount`,
 1 AS `outstanding_amount`*/;
SET character_set_client = @saved_cs_client;

--
-- Table structure for table `loans`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `loans` (
  `loan_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `loan_uuid` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `user_id` bigint unsigned NOT NULL,
  `farm_id` bigint unsigned NOT NULL,
  `contact_id` bigint unsigned NOT NULL,
  `loan_type` enum('borrowed','lent') COLLATE utf8mb4_unicode_ci NOT NULL,
  `principal_amount` decimal(20,2) NOT NULL,
  `loan_date` date NOT NULL,
  `due_date` date DEFAULT NULL,
  `purpose` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` enum('draft','posted','voided') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'draft',
  `notes` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`loan_id`),
  UNIQUE KEY `loan_uuid` (`loan_uuid`),
  KEY `farm_id` (`farm_id`),
  KEY `contact_id` (`contact_id`),
  KEY `idx_loan_user_type` (`user_id`,`loan_type`),
  KEY `idx_loan_due_date` (`due_date`),
  CONSTRAINT `loans_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`),
  CONSTRAINT `loans_ibfk_2` FOREIGN KEY (`farm_id`) REFERENCES `farms` (`farm_id`),
  CONSTRAINT `loans_ibfk_3` FOREIGN KEY (`contact_id`) REFERENCES `contacts` (`contact_id`),
  CONSTRAINT `loans_chk_1` CHECK ((`principal_amount` > 0)),
  CONSTRAINT `loans_chk_2` CHECK (((`due_date` is null) or (`due_date` >= `loan_date`)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Temporary view structure for view `low_stock_alerts`
--

SET @saved_cs_client     = @@character_set_client;
/*!50503 SET character_set_client = utf8mb4 */;
/*!50001 CREATE VIEW `low_stock_alerts` AS SELECT 
 1 AS `inventory_id`,
 1 AS `farm_id`,
 1 AS `item_name`,
 1 AS `inventory_type`,
 1 AS `category`,
 1 AS `base_unit`,
 1 AS `minimum_stock`,
 1 AS `current_stock`*/;
SET character_set_client = @saved_cs_client;

--
-- Table structure for table `payment_allocations`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `payment_allocations` (
  `allocation_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `payment_id` bigint unsigned NOT NULL,
  `sale_id` bigint unsigned DEFAULT NULL,
  `expense_id` bigint unsigned DEFAULT NULL,
  `loan_id` bigint unsigned DEFAULT NULL,
  `allocated_amount` decimal(30,2) NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`allocation_id`),
  UNIQUE KEY `payment_id` (`payment_id`,`sale_id`),
  UNIQUE KEY `payment_id_2` (`payment_id`,`expense_id`),
  UNIQUE KEY `payment_id_3` (`payment_id`,`loan_id`),
  KEY `idx_allocation_sale` (`sale_id`),
  KEY `idx_allocation_expense` (`expense_id`),
  KEY `idx_allocation_loan` (`loan_id`),
  CONSTRAINT `payment_allocations_ibfk_1` FOREIGN KEY (`payment_id`) REFERENCES `payments` (`payment_id`),
  CONSTRAINT `payment_allocations_ibfk_2` FOREIGN KEY (`sale_id`) REFERENCES `sales` (`sale_id`),
  CONSTRAINT `payment_allocations_ibfk_3` FOREIGN KEY (`expense_id`) REFERENCES `expenses` (`expense_id`),
  CONSTRAINT `payment_allocations_ibfk_4` FOREIGN KEY (`loan_id`) REFERENCES `loans` (`loan_id`),
  CONSTRAINT `payment_allocations_chk_1` CHECK ((`allocated_amount` > 0)),
  CONSTRAINT `payment_allocations_chk_2` CHECK (((((`sale_id` is not null) + (`expense_id` is not null)) + (`loan_id` is not null)) = 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `payments`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `payments` (
  `payment_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `payment_uuid` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `user_id` bigint unsigned NOT NULL,
  `farm_id` bigint unsigned NOT NULL,
  `contact_id` bigint unsigned DEFAULT NULL,
  `payment_date` date NOT NULL,
  `direction` enum('received','paid') COLLATE utf8mb4_unicode_ci NOT NULL,
  `amount` decimal(30,2) NOT NULL,
  `payment_method` enum('cash','bank_transfer','mobile_wallet','cheque','other') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'cash',
  `reference_number` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` enum('draft','posted','voided') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'draft',
  `notes` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`payment_id`),
  UNIQUE KEY `payment_uuid` (`payment_uuid`),
  KEY `farm_id` (`farm_id`),
  KEY `idx_payment_user_date` (`user_id`,`payment_date`),
  KEY `idx_payment_contact` (`contact_id`,`payment_date`),
  CONSTRAINT `payments_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`),
  CONSTRAINT `payments_ibfk_2` FOREIGN KEY (`farm_id`) REFERENCES `farms` (`farm_id`),
  CONSTRAINT `payments_ibfk_3` FOREIGN KEY (`contact_id`) REFERENCES `contacts` (`contact_id`),
  CONSTRAINT `payments_chk_1` CHECK ((`amount` > 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `plots`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `plots` (
  `plot_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `farm_id` bigint unsigned NOT NULL,
  `plot_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `area_acres` decimal(12,6) NOT NULL,
  `ownership_type` enum('owned','leased') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'owned',
  `soil_type` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `irrigation_type` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `notes` text COLLATE utf8mb4_unicode_ci,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`plot_id`),
  UNIQUE KEY `farm_id` (`farm_id`,`plot_name`),
  CONSTRAINT `plots_ibfk_1` FOREIGN KEY (`farm_id`) REFERENCES `farms` (`farm_id`) ON DELETE RESTRICT,
  CONSTRAINT `plots_chk_1` CHECK ((`area_acres` > 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `sale_items`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sale_items` (
  `sale_item_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `sale_id` bigint unsigned NOT NULL,
  `inventory_id` bigint unsigned NOT NULL,
  `plot_id` bigint unsigned DEFAULT NULL,
  `season_id` bigint unsigned DEFAULT NULL,
  `stock_movement_id` bigint unsigned DEFAULT NULL,
  `quantity` decimal(15,3) NOT NULL,
  `unit` enum('kg','maund','tonne') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'kg',
  `unit_price` decimal(15,4) NOT NULL,
  `quantity_kg` decimal(20,3) GENERATED ALWAYS AS ((case when (`unit` = _utf8mb4'kg') then `quantity` when (`unit` = _utf8mb4'maund') then (`quantity` * 40) when (`unit` = _utf8mb4'tonne') then (`quantity` * 1000) end)) STORED,
  `gross_amount` decimal(28,2) GENERATED ALWAYS AS (round((`quantity` * `unit_price`),2)) STORED,
  `notes` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`sale_item_id`),
  UNIQUE KEY `stock_movement_id` (`stock_movement_id`),
  KEY `sale_id` (`sale_id`),
  KEY `plot_id` (`plot_id`),
  KEY `idx_sale_item_inventory` (`inventory_id`),
  KEY `idx_sale_item_season` (`season_id`),
  CONSTRAINT `sale_items_ibfk_1` FOREIGN KEY (`sale_id`) REFERENCES `sales` (`sale_id`) ON DELETE RESTRICT,
  CONSTRAINT `sale_items_ibfk_2` FOREIGN KEY (`inventory_id`) REFERENCES `inventory_items` (`inventory_id`) ON DELETE RESTRICT,
  CONSTRAINT `sale_items_ibfk_3` FOREIGN KEY (`plot_id`) REFERENCES `plots` (`plot_id`) ON DELETE RESTRICT,
  CONSTRAINT `sale_items_ibfk_4` FOREIGN KEY (`season_id`) REFERENCES `crop_seasons` (`season_id`) ON DELETE RESTRICT,
  CONSTRAINT `sale_items_ibfk_5` FOREIGN KEY (`stock_movement_id`) REFERENCES `stock_movements` (`movement_id`) ON DELETE RESTRICT,
  CONSTRAINT `sale_items_chk_1` CHECK ((`quantity` > 0)),
  CONSTRAINT `sale_items_chk_2` CHECK ((`unit_price` >= 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Temporary view structure for view `sale_payment_balances`
--

SET @saved_cs_client     = @@character_set_client;
/*!50503 SET character_set_client = utf8mb4 */;
/*!50001 CREATE VIEW `sale_payment_balances` AS SELECT 
 1 AS `sale_id`,
 1 AS `user_id`,
 1 AS `farm_id`,
 1 AS `buyer_id`,
 1 AS `invoice_number`,
 1 AS `sale_date`,
 1 AS `payment_due_date`,
 1 AS `status`,
 1 AS `total_quantity_kg`,
 1 AS `gross_amount`,
 1 AS `commission`,
 1 AS `transport_deduction`,
 1 AS `other_deductions`,
 1 AS `total_deductions`,
 1 AS `net_amount`,
 1 AS `amount_received`,
 1 AS `outstanding_amount`*/;
SET character_set_client = @saved_cs_client;

--
-- Temporary view structure for view `sale_totals`
--

SET @saved_cs_client     = @@character_set_client;
/*!50503 SET character_set_client = utf8mb4 */;
/*!50001 CREATE VIEW `sale_totals` AS SELECT 
 1 AS `sale_id`,
 1 AS `user_id`,
 1 AS `farm_id`,
 1 AS `buyer_id`,
 1 AS `invoice_number`,
 1 AS `sale_date`,
 1 AS `payment_due_date`,
 1 AS `status`,
 1 AS `total_quantity_kg`,
 1 AS `gross_amount`,
 1 AS `commission`,
 1 AS `transport_deduction`,
 1 AS `other_deductions`,
 1 AS `total_deductions`,
 1 AS `net_amount`*/;
SET character_set_client = @saved_cs_client;

--
-- Table structure for table `sales`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sales` (
  `sale_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `sale_uuid` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `user_id` bigint unsigned NOT NULL,
  `farm_id` bigint unsigned NOT NULL,
  `buyer_id` bigint unsigned NOT NULL,
  `invoice_number` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `sale_date` date NOT NULL,
  `payment_due_date` date DEFAULT NULL,
  `commission` decimal(15,2) NOT NULL DEFAULT '0.00',
  `transport_deduction` decimal(15,2) NOT NULL DEFAULT '0.00',
  `other_deductions` decimal(15,2) NOT NULL DEFAULT '0.00',
  `deduction_notes` text COLLATE utf8mb4_unicode_ci,
  `status` enum('draft','posted','voided') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'draft',
  `notes` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`sale_id`),
  UNIQUE KEY `sale_uuid` (`sale_uuid`),
  UNIQUE KEY `user_id` (`user_id`,`invoice_number`),
  KEY `idx_sale_user_date` (`user_id`,`sale_date`),
  KEY `idx_sale_buyer_date` (`buyer_id`,`sale_date`),
  KEY `idx_sale_farm_date` (`farm_id`,`sale_date`),
  CONSTRAINT `sales_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE RESTRICT,
  CONSTRAINT `sales_ibfk_2` FOREIGN KEY (`farm_id`) REFERENCES `farms` (`farm_id`) ON DELETE RESTRICT,
  CONSTRAINT `sales_ibfk_3` FOREIGN KEY (`buyer_id`) REFERENCES `contacts` (`contact_id`) ON DELETE RESTRICT,
  CONSTRAINT `sales_chk_1` CHECK ((`commission` >= 0)),
  CONSTRAINT `sales_chk_2` CHECK ((`transport_deduction` >= 0)),
  CONSTRAINT `sales_chk_3` CHECK ((`other_deductions` >= 0)),
  CONSTRAINT `sales_chk_4` CHECK (((`payment_due_date` is null) or (`payment_due_date` >= `sale_date`)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `scan_sessions`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `scan_sessions` (
  `session_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `plot_id` bigint unsigned DEFAULT NULL,
  `season_id` bigint unsigned DEFAULT NULL,
  `session_uuid` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `source` enum('image','live','video') COLLATE utf8mb4_unicode_ci NOT NULL,
  `detection_mode` enum('fast','precision') COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` enum('running','completed','stopped','failed') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'running',
  `started_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `ended_at` datetime(3) DEFAULT NULL,
  `notes` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`session_id`),
  UNIQUE KEY `session_uuid` (`session_uuid`),
  KEY `season_id` (`season_id`),
  KEY `idx_session_user_date` (`user_id`,`started_at`),
  KEY `idx_session_plot` (`plot_id`,`started_at`),
  CONSTRAINT `scan_sessions_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE RESTRICT,
  CONSTRAINT `scan_sessions_ibfk_2` FOREIGN KEY (`plot_id`) REFERENCES `plots` (`plot_id`) ON DELETE RESTRICT,
  CONSTRAINT `scan_sessions_ibfk_3` FOREIGN KEY (`season_id`) REFERENCES `crop_seasons` (`season_id`) ON DELETE RESTRICT,
  CONSTRAINT `scan_sessions_chk_1` CHECK (((`ended_at` is null) or (`ended_at` >= `started_at`)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `scans`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `scans` (
  `scan_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `session_id` bigint unsigned NOT NULL,
  `scan_uuid` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `scanned_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `original_image_path` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `processed_image_path` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `image_width` int unsigned NOT NULL,
  `image_height` int unsigned NOT NULL,
  `frame_number` int unsigned NOT NULL DEFAULT '0',
  `video_timestamp_ms` bigint unsigned DEFAULT NULL,
  `detection_mode` enum('fast','precision') COLLATE utf8mb4_unicode_ci NOT NULL,
  `confidence_threshold` decimal(5,2) NOT NULL,
  `processing_ms` decimal(12,3) NOT NULL,
  `model_version` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'OpenWeed V3',
  `simulation_enabled` tinyint(1) NOT NULL DEFAULT '0',
  `spray_recommended` tinyint(1) NOT NULL DEFAULT '0',
  PRIMARY KEY (`scan_id`),
  UNIQUE KEY `scan_uuid` (`scan_uuid`),
  UNIQUE KEY `session_id` (`session_id`,`frame_number`),
  KEY `idx_scan_date` (`scanned_at`),
  CONSTRAINT `scans_ibfk_1` FOREIGN KEY (`session_id`) REFERENCES `scan_sessions` (`session_id`) ON DELETE RESTRICT,
  CONSTRAINT `scans_chk_1` CHECK ((`image_width` > 0)),
  CONSTRAINT `scans_chk_2` CHECK ((`image_height` > 0)),
  CONSTRAINT `scans_chk_3` CHECK ((`processing_ms` >= 0)),
  CONSTRAINT `scans_chk_4` CHECK ((`confidence_threshold` between 0 and 100))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `stock_movements`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `stock_movements` (
  `movement_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `movement_uuid` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `inventory_id` bigint unsigned NOT NULL,
  `plot_id` bigint unsigned DEFAULT NULL,
  `season_id` bigint unsigned DEFAULT NULL,
  `contact_id` bigint unsigned DEFAULT NULL,
  `expense_id` bigint unsigned DEFAULT NULL,
  `treatment_id` bigint unsigned DEFAULT NULL,
  `movement_type` enum('opening_stock','purchase','consumption','harvest','sale','wastage','adjustment_in','adjustment_out') COLLATE utf8mb4_unicode_ci NOT NULL,
  `movement_date` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `quantity` decimal(15,3) NOT NULL,
  `unit_cost` decimal(15,4) NOT NULL DEFAULT '0.0000',
  `total_value` decimal(26,2) GENERATED ALWAYS AS (round((`quantity` * `unit_cost`),2)) STORED,
  `reversal_of` bigint unsigned DEFAULT NULL,
  `notes` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`movement_id`),
  UNIQUE KEY `movement_uuid` (`movement_uuid`),
  UNIQUE KEY `reversal_of` (`reversal_of`),
  UNIQUE KEY `expense_id` (`expense_id`),
  KEY `plot_id` (`plot_id`),
  KEY `contact_id` (`contact_id`),
  KEY `treatment_id` (`treatment_id`),
  KEY `idx_stock_item_date` (`inventory_id`,`movement_date`),
  KEY `idx_stock_season` (`season_id`),
  KEY `idx_stock_type` (`movement_type`,`movement_date`),
  CONSTRAINT `stock_movements_ibfk_1` FOREIGN KEY (`inventory_id`) REFERENCES `inventory_items` (`inventory_id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_movements_ibfk_2` FOREIGN KEY (`plot_id`) REFERENCES `plots` (`plot_id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_movements_ibfk_3` FOREIGN KEY (`season_id`) REFERENCES `crop_seasons` (`season_id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_movements_ibfk_4` FOREIGN KEY (`contact_id`) REFERENCES `contacts` (`contact_id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_movements_ibfk_5` FOREIGN KEY (`expense_id`) REFERENCES `expenses` (`expense_id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_movements_ibfk_6` FOREIGN KEY (`treatment_id`) REFERENCES `treatments` (`treatment_id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_movements_ibfk_7` FOREIGN KEY (`reversal_of`) REFERENCES `stock_movements` (`movement_id`) ON DELETE RESTRICT,
  CONSTRAINT `stock_movements_chk_1` CHECK ((`quantity` > 0)),
  CONSTRAINT `stock_movements_chk_2` CHECK ((`unit_cost` >= 0)),
  CONSTRAINT `stock_movements_chk_3` CHECK (((`movement_type` <> _utf8mb4'purchase') or (`expense_id` is not null))),
  CONSTRAINT `stock_movements_chk_4` CHECK (((`movement_type` <> _utf8mb4'harvest') or (`season_id` is not null)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Temporary view structure for view `task_deadlines`
--

SET @saved_cs_client     = @@character_set_client;
/*!50503 SET character_set_client = utf8mb4 */;
/*!50001 CREATE VIEW `task_deadlines` AS SELECT 
 1 AS `task_id`,
 1 AS `task_uuid`,
 1 AS `user_id`,
 1 AS `farm_id`,
 1 AS `plot_id`,
 1 AS `season_id`,
 1 AS `expense_id`,
 1 AS `sale_id`,
 1 AS `loan_id`,
 1 AS `lease_id`,
 1 AS `title`,
 1 AS `description`,
 1 AS `task_type`,
 1 AS `priority`,
 1 AS `status`,
 1 AS `due_date`,
 1 AS `due_time`,
 1 AS `reminder_at`,
 1 AS `reminder_sent_at`,
 1 AS `recurrence`,
 1 AS `recurrence_interval`,
 1 AS `recurrence_end_date`,
 1 AS `previous_task_id`,
 1 AS `completed_at`,
 1 AS `archived_at`,
 1 AS `notes`,
 1 AS `created_at`,
 1 AS `updated_at`,
 1 AS `deadline_status`*/;
SET character_set_client = @saved_cs_client;

--
-- Table structure for table `tasks`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `tasks` (
  `task_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `task_uuid` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `user_id` bigint unsigned NOT NULL,
  `farm_id` bigint unsigned NOT NULL,
  `plot_id` bigint unsigned DEFAULT NULL,
  `season_id` bigint unsigned DEFAULT NULL,
  `expense_id` bigint unsigned DEFAULT NULL,
  `sale_id` bigint unsigned DEFAULT NULL,
  `loan_id` bigint unsigned DEFAULT NULL,
  `lease_id` bigint unsigned DEFAULT NULL,
  `title` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `task_type` enum('irrigation','fertilization','sowing','crop_protection','weed_treatment','harvesting','purchasing','payment','collection','loan_repayment','lease_renewal','equipment_maintenance','custom') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'custom',
  `priority` enum('low','medium','high','urgent') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'medium',
  `status` enum('pending','in_progress','completed','cancelled') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
  `due_date` date NOT NULL,
  `due_time` time DEFAULT NULL,
  `reminder_at` datetime DEFAULT NULL,
  `reminder_sent_at` datetime DEFAULT NULL,
  `recurrence` enum('none','daily','weekly','monthly','yearly') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'none',
  `recurrence_interval` int unsigned NOT NULL DEFAULT '1',
  `recurrence_end_date` date DEFAULT NULL,
  `previous_task_id` bigint unsigned DEFAULT NULL,
  `completed_at` datetime DEFAULT NULL,
  `archived_at` datetime DEFAULT NULL,
  `notes` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`task_id`),
  UNIQUE KEY `task_uuid` (`task_uuid`),
  UNIQUE KEY `previous_task_id` (`previous_task_id`),
  KEY `plot_id` (`plot_id`),
  KEY `season_id` (`season_id`),
  KEY `expense_id` (`expense_id`),
  KEY `sale_id` (`sale_id`),
  KEY `loan_id` (`loan_id`),
  KEY `lease_id` (`lease_id`),
  KEY `idx_task_user_status` (`user_id`,`status`,`due_date`),
  KEY `idx_task_farm` (`farm_id`,`due_date`),
  KEY `idx_task_reminder` (`status`,`reminder_at`),
  CONSTRAINT `tasks_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`),
  CONSTRAINT `tasks_ibfk_2` FOREIGN KEY (`farm_id`) REFERENCES `farms` (`farm_id`),
  CONSTRAINT `tasks_ibfk_3` FOREIGN KEY (`plot_id`) REFERENCES `plots` (`plot_id`),
  CONSTRAINT `tasks_ibfk_4` FOREIGN KEY (`season_id`) REFERENCES `crop_seasons` (`season_id`),
  CONSTRAINT `tasks_ibfk_5` FOREIGN KEY (`expense_id`) REFERENCES `expenses` (`expense_id`),
  CONSTRAINT `tasks_ibfk_6` FOREIGN KEY (`sale_id`) REFERENCES `sales` (`sale_id`),
  CONSTRAINT `tasks_ibfk_7` FOREIGN KEY (`loan_id`) REFERENCES `loans` (`loan_id`),
  CONSTRAINT `tasks_ibfk_8` FOREIGN KEY (`lease_id`) REFERENCES `leases` (`lease_id`),
  CONSTRAINT `tasks_ibfk_9` FOREIGN KEY (`previous_task_id`) REFERENCES `tasks` (`task_id`),
  CONSTRAINT `tasks_chk_1` CHECK ((`recurrence_interval` > 0)),
  CONSTRAINT `tasks_chk_2` CHECK (((`recurrence_end_date` is null) or (`recurrence_end_date` >= `due_date`))),
  CONSTRAINT `tasks_chk_3` CHECK (((`status` <> _utf8mb4'completed') or (`completed_at` is not null))),
  CONSTRAINT `tasks_chk_4` CHECK ((((((`expense_id` is not null) + (`sale_id` is not null)) + (`loan_id` is not null)) + (`lease_id` is not null)) <= 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `treatment_detections`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `treatment_detections` (
  `treatment_id` bigint unsigned NOT NULL,
  `detection_id` bigint unsigned NOT NULL,
  `outcome` enum('pending','treated','removed','regrowth','unsuccessful') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
  `verified_at` datetime DEFAULT NULL,
  `notes` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`treatment_id`,`detection_id`),
  KEY `idx_detection_treatment` (`detection_id`,`outcome`),
  CONSTRAINT `treatment_detections_ibfk_1` FOREIGN KEY (`treatment_id`) REFERENCES `treatments` (`treatment_id`) ON DELETE RESTRICT,
  CONSTRAINT `treatment_detections_ibfk_2` FOREIGN KEY (`detection_id`) REFERENCES `detections` (`detection_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `treatments`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `treatments` (
  `treatment_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `treatment_uuid` char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `user_id` bigint unsigned NOT NULL,
  `plot_id` bigint unsigned DEFAULT NULL,
  `season_id` bigint unsigned DEFAULT NULL,
  `treatment_date` date DEFAULT NULL,
  `treatment_method` enum('manual_removal','herbicide','mechanical','other') COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` enum('pending','in_progress','completed','cancelled') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
  `herbicide_name` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `chemical_quantity` decimal(12,3) NOT NULL DEFAULT '0.000',
  `chemical_unit` enum('ml','litre','gram','kg') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `chemical_cost` decimal(15,2) NOT NULL DEFAULT '0.00',
  `labour_cost` decimal(15,2) NOT NULL DEFAULT '0.00',
  `equipment_cost` decimal(15,2) NOT NULL DEFAULT '0.00',
  `other_cost` decimal(15,2) NOT NULL DEFAULT '0.00',
  `total_cost` decimal(16,2) GENERATED ALWAYS AS ((((`chemical_cost` + `labour_cost`) + `equipment_cost`) + `other_cost`)) STORED,
  `notes` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`treatment_id`),
  UNIQUE KEY `treatment_uuid` (`treatment_uuid`),
  KEY `season_id` (`season_id`),
  KEY `idx_treatment_user_status` (`user_id`,`status`),
  KEY `idx_treatment_plot_date` (`plot_id`,`treatment_date`),
  CONSTRAINT `treatments_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE RESTRICT,
  CONSTRAINT `treatments_ibfk_2` FOREIGN KEY (`plot_id`) REFERENCES `plots` (`plot_id`) ON DELETE RESTRICT,
  CONSTRAINT `treatments_ibfk_3` FOREIGN KEY (`season_id`) REFERENCES `crop_seasons` (`season_id`) ON DELETE RESTRICT,
  CONSTRAINT `treatments_chk_1` CHECK ((`chemical_quantity` >= 0)),
  CONSTRAINT `treatments_chk_2` CHECK ((`chemical_cost` >= 0)),
  CONSTRAINT `treatments_chk_3` CHECK ((`labour_cost` >= 0)),
  CONSTRAINT `treatments_chk_4` CHECK ((`equipment_cost` >= 0)),
  CONSTRAINT `treatments_chk_5` CHECK ((`other_cost` >= 0)),
  CONSTRAINT `treatments_chk_6` CHECK (((`chemical_quantity` = 0) or (`chemical_unit` is not null))),
  CONSTRAINT `treatments_chk_7` CHECK (((`status` <> _utf8mb4'completed') or (`treatment_date` is not null)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `user_settings`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_settings` (
  `user_id` bigint unsigned NOT NULL,
  `language` enum('en','ur') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'en',
  `theme` enum('light','dark') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'light',
  `currency` char(3) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PKR',
  `land_unit` enum('acre','kanal','marla') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'acre',
  `weight_unit` enum('kg','tonne') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'kg',
  `weather_city` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `notifications_enabled` tinyint(1) NOT NULL DEFAULT '1',
  `timezone` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Asia/Karachi',
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`),
  CONSTRAINT `user_settings_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `users`
--

/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `user_id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `full_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `phone` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `password_hash` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`),
  UNIQUE KEY `email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Final view structure for view `expense_payment_balances`
--

/*!50001 DROP VIEW IF EXISTS `expense_payment_balances`*/;
/*!50001 SET @saved_cs_client          = @@character_set_client */;
/*!50001 SET @saved_cs_results         = @@character_set_results */;
/*!50001 SET @saved_col_connection     = @@collation_connection */;
/*!50001 SET character_set_client      = utf8mb4 */;
/*!50001 SET character_set_results     = utf8mb4 */;
/*!50001 SET collation_connection      = utf8mb4_0900_ai_ci */;
/*!50001 CREATE ALGORITHM=UNDEFINED */
/*!50013 SQL SECURITY INVOKER */
/*!50001 VIEW `expense_payment_balances` AS select `e`.`expense_id` AS `expense_id`,`e`.`user_id` AS `user_id`,`e`.`farm_id` AS `farm_id`,`e`.`contact_id` AS `contact_id`,`e`.`expense_date` AS `expense_date`,`e`.`payment_due_date` AS `payment_due_date`,`e`.`description` AS `description`,`e`.`total_amount` AS `total_amount`,coalesce(`p`.`amount_paid`,0) AS `amount_paid`,(`e`.`total_amount` - coalesce(`p`.`amount_paid`,0)) AS `outstanding_amount` from (`expenses` `e` left join (select `a`.`expense_id` AS `expense_id`,sum(`a`.`allocated_amount`) AS `amount_paid` from (`payment_allocations` `a` join `payments` `p` on((`a`.`payment_id` = `p`.`payment_id`))) where ((`p`.`status` = 'posted') and (`p`.`direction` = 'paid') and (`a`.`expense_id` is not null)) group by `a`.`expense_id`) `p` on((`e`.`expense_id` = `p`.`expense_id`))) where (`e`.`status` = 'active') */;
/*!50001 SET character_set_client      = @saved_cs_client */;
/*!50001 SET character_set_results     = @saved_cs_results */;
/*!50001 SET collation_connection      = @saved_col_connection */;

--
-- Final view structure for view `financial_ledger`
--

/*!50001 DROP VIEW IF EXISTS `financial_ledger`*/;
/*!50001 SET @saved_cs_client          = @@character_set_client */;
/*!50001 SET @saved_cs_results         = @@character_set_results */;
/*!50001 SET @saved_col_connection     = @@collation_connection */;
/*!50001 SET character_set_client      = utf8mb4 */;
/*!50001 SET character_set_results     = utf8mb4 */;
/*!50001 SET collation_connection      = utf8mb4_0900_ai_ci */;
/*!50001 CREATE ALGORITHM=UNDEFINED */
/*!50013 SQL SECURITY INVOKER */
/*!50001 VIEW `financial_ledger` AS select 'sale' AS `source_type`,`sale_payment_balances`.`sale_id` AS `source_id`,`sale_payment_balances`.`user_id` AS `user_id`,`sale_payment_balances`.`farm_id` AS `farm_id`,`sale_payment_balances`.`buyer_id` AS `contact_id`,`sale_payment_balances`.`sale_date` AS `transaction_date`,`sale_payment_balances`.`payment_due_date` AS `due_date`,'receivable' AS `balance_type`,`sale_payment_balances`.`net_amount` AS `original_amount`,`sale_payment_balances`.`amount_received` AS `settled_amount`,`sale_payment_balances`.`outstanding_amount` AS `outstanding_amount` from `sale_payment_balances` union all select 'expense' AS `expense`,`expense_payment_balances`.`expense_id` AS `expense_id`,`expense_payment_balances`.`user_id` AS `user_id`,`expense_payment_balances`.`farm_id` AS `farm_id`,`expense_payment_balances`.`contact_id` AS `contact_id`,`expense_payment_balances`.`expense_date` AS `expense_date`,`expense_payment_balances`.`payment_due_date` AS `payment_due_date`,'payable' AS `payable`,`expense_payment_balances`.`total_amount` AS `total_amount`,`expense_payment_balances`.`amount_paid` AS `amount_paid`,`expense_payment_balances`.`outstanding_amount` AS `outstanding_amount` from `expense_payment_balances` union all select 'loan' AS `loan`,`loan_payment_balances`.`loan_id` AS `loan_id`,`loan_payment_balances`.`user_id` AS `user_id`,`loan_payment_balances`.`farm_id` AS `farm_id`,`loan_payment_balances`.`contact_id` AS `contact_id`,`loan_payment_balances`.`loan_date` AS `loan_date`,`loan_payment_balances`.`due_date` AS `due_date`,(case when (`loan_payment_balances`.`loan_type` = 'borrowed') then 'payable' else 'receivable' end) AS `Name_exp_30`,`loan_payment_balances`.`principal_amount` AS `principal_amount`,`loan_payment_balances`.`repaid_amount` AS `repaid_amount`,`loan_payment_balances`.`outstanding_amount` AS `outstanding_amount` from `loan_payment_balances` */;
/*!50001 SET character_set_client      = @saved_cs_client */;
/*!50001 SET character_set_results     = @saved_cs_results */;
/*!50001 SET collation_connection      = @saved_col_connection */;

--
-- Final view structure for view `inventory_balances`
--

/*!50001 DROP VIEW IF EXISTS `inventory_balances`*/;
/*!50001 SET @saved_cs_client          = @@character_set_client */;
/*!50001 SET @saved_cs_results         = @@character_set_results */;
/*!50001 SET @saved_col_connection     = @@collation_connection */;
/*!50001 SET character_set_client      = utf8mb4 */;
/*!50001 SET character_set_results     = utf8mb4 */;
/*!50001 SET collation_connection      = utf8mb4_0900_ai_ci */;
/*!50001 CREATE ALGORITHM=UNDEFINED */
/*!50013 SQL SECURITY INVOKER */
/*!50001 VIEW `inventory_balances` AS select `i`.`inventory_id` AS `inventory_id`,`i`.`farm_id` AS `farm_id`,`i`.`item_name` AS `item_name`,`i`.`inventory_type` AS `inventory_type`,`i`.`category` AS `category`,`i`.`base_unit` AS `base_unit`,`i`.`minimum_stock` AS `minimum_stock`,coalesce(sum((case when (`m`.`movement_type` in ('opening_stock','purchase','harvest','adjustment_in')) then `m`.`quantity` when (`m`.`movement_type` in ('consumption','sale','wastage','adjustment_out')) then -(`m`.`quantity`) else 0 end)),0) AS `current_stock` from (`inventory_items` `i` left join `stock_movements` `m` on((`i`.`inventory_id` = `m`.`inventory_id`))) group by `i`.`inventory_id`,`i`.`farm_id`,`i`.`item_name`,`i`.`inventory_type`,`i`.`category`,`i`.`base_unit`,`i`.`minimum_stock` */;
/*!50001 SET character_set_client      = @saved_cs_client */;
/*!50001 SET character_set_results     = @saved_cs_results */;
/*!50001 SET collation_connection      = @saved_col_connection */;

--
-- Final view structure for view `ledger_payment_status`
--

/*!50001 DROP VIEW IF EXISTS `ledger_payment_status`*/;
/*!50001 SET @saved_cs_client          = @@character_set_client */;
/*!50001 SET @saved_cs_results         = @@character_set_results */;
/*!50001 SET @saved_col_connection     = @@collation_connection */;
/*!50001 SET character_set_client      = utf8mb4 */;
/*!50001 SET character_set_results     = utf8mb4 */;
/*!50001 SET collation_connection      = utf8mb4_0900_ai_ci */;
/*!50001 CREATE ALGORITHM=UNDEFINED */
/*!50013 SQL SECURITY INVOKER */
/*!50001 VIEW `ledger_payment_status` AS select `financial_ledger`.`source_type` AS `source_type`,`financial_ledger`.`source_id` AS `source_id`,`financial_ledger`.`user_id` AS `user_id`,`financial_ledger`.`farm_id` AS `farm_id`,`financial_ledger`.`contact_id` AS `contact_id`,`financial_ledger`.`transaction_date` AS `transaction_date`,`financial_ledger`.`due_date` AS `due_date`,`financial_ledger`.`balance_type` AS `balance_type`,`financial_ledger`.`original_amount` AS `original_amount`,`financial_ledger`.`settled_amount` AS `settled_amount`,`financial_ledger`.`outstanding_amount` AS `outstanding_amount`,(case when (`financial_ledger`.`outstanding_amount` < 0) then 'overpaid' when (`financial_ledger`.`outstanding_amount` = 0) then 'settled' when (`financial_ledger`.`due_date` < curdate()) then 'overdue' when (`financial_ledger`.`settled_amount` > 0) then 'partially_paid' else 'unpaid' end) AS `payment_status` from `financial_ledger` */;
/*!50001 SET character_set_client      = @saved_cs_client */;
/*!50001 SET character_set_results     = @saved_cs_results */;
/*!50001 SET collation_connection      = @saved_col_connection */;

--
-- Final view structure for view `loan_payment_balances`
--

/*!50001 DROP VIEW IF EXISTS `loan_payment_balances`*/;
/*!50001 SET @saved_cs_client          = @@character_set_client */;
/*!50001 SET @saved_cs_results         = @@character_set_results */;
/*!50001 SET @saved_col_connection     = @@collation_connection */;
/*!50001 SET character_set_client      = utf8mb4 */;
/*!50001 SET character_set_results     = utf8mb4 */;
/*!50001 SET collation_connection      = utf8mb4_0900_ai_ci */;
/*!50001 CREATE ALGORITHM=UNDEFINED */
/*!50013 SQL SECURITY INVOKER */
/*!50001 VIEW `loan_payment_balances` AS select `l`.`loan_id` AS `loan_id`,`l`.`loan_uuid` AS `loan_uuid`,`l`.`user_id` AS `user_id`,`l`.`farm_id` AS `farm_id`,`l`.`contact_id` AS `contact_id`,`l`.`loan_type` AS `loan_type`,`l`.`principal_amount` AS `principal_amount`,`l`.`loan_date` AS `loan_date`,`l`.`due_date` AS `due_date`,`l`.`purpose` AS `purpose`,`l`.`status` AS `status`,`l`.`notes` AS `notes`,`l`.`created_at` AS `created_at`,`l`.`updated_at` AS `updated_at`,coalesce(`p`.`repaid_amount`,0) AS `repaid_amount`,(`l`.`principal_amount` - coalesce(`p`.`repaid_amount`,0)) AS `outstanding_amount` from (`loans` `l` left join (select `a`.`loan_id` AS `loan_id`,sum(`a`.`allocated_amount`) AS `repaid_amount` from ((`payment_allocations` `a` join `payments` `p` on((`a`.`payment_id` = `p`.`payment_id`))) join `loans` `l` on((`a`.`loan_id` = `l`.`loan_id`))) where ((`p`.`status` = 'posted') and (((`l`.`loan_type` = 'borrowed') and (`p`.`direction` = 'paid')) or ((`l`.`loan_type` = 'lent') and (`p`.`direction` = 'received')))) group by `a`.`loan_id`) `p` on((`l`.`loan_id` = `p`.`loan_id`))) where (`l`.`status` = 'posted') */;
/*!50001 SET character_set_client      = @saved_cs_client */;
/*!50001 SET character_set_results     = @saved_cs_results */;
/*!50001 SET collation_connection      = @saved_col_connection */;

--
-- Final view structure for view `low_stock_alerts`
--

/*!50001 DROP VIEW IF EXISTS `low_stock_alerts`*/;
/*!50001 SET @saved_cs_client          = @@character_set_client */;
/*!50001 SET @saved_cs_results         = @@character_set_results */;
/*!50001 SET @saved_col_connection     = @@collation_connection */;
/*!50001 SET character_set_client      = utf8mb4 */;
/*!50001 SET character_set_results     = utf8mb4 */;
/*!50001 SET collation_connection      = utf8mb4_0900_ai_ci */;
/*!50001 CREATE ALGORITHM=UNDEFINED */
/*!50013 SQL SECURITY INVOKER */
/*!50001 VIEW `low_stock_alerts` AS select `inventory_balances`.`inventory_id` AS `inventory_id`,`inventory_balances`.`farm_id` AS `farm_id`,`inventory_balances`.`item_name` AS `item_name`,`inventory_balances`.`inventory_type` AS `inventory_type`,`inventory_balances`.`category` AS `category`,`inventory_balances`.`base_unit` AS `base_unit`,`inventory_balances`.`minimum_stock` AS `minimum_stock`,`inventory_balances`.`current_stock` AS `current_stock` from `inventory_balances` where ((`inventory_balances`.`current_stock` <= `inventory_balances`.`minimum_stock`) and (`inventory_balances`.`inventory_type` = 'supply')) */;
/*!50001 SET character_set_client      = @saved_cs_client */;
/*!50001 SET character_set_results     = @saved_cs_results */;
/*!50001 SET collation_connection      = @saved_col_connection */;

--
-- Final view structure for view `sale_payment_balances`
--

/*!50001 DROP VIEW IF EXISTS `sale_payment_balances`*/;
/*!50001 SET @saved_cs_client          = @@character_set_client */;
/*!50001 SET @saved_cs_results         = @@character_set_results */;
/*!50001 SET @saved_col_connection     = @@collation_connection */;
/*!50001 SET character_set_client      = utf8mb4 */;
/*!50001 SET character_set_results     = utf8mb4 */;
/*!50001 SET collation_connection      = utf8mb4_0900_ai_ci */;
/*!50001 CREATE ALGORITHM=UNDEFINED */
/*!50013 SQL SECURITY INVOKER */
/*!50001 VIEW `sale_payment_balances` AS select `s`.`sale_id` AS `sale_id`,`s`.`user_id` AS `user_id`,`s`.`farm_id` AS `farm_id`,`s`.`buyer_id` AS `buyer_id`,`s`.`invoice_number` AS `invoice_number`,`s`.`sale_date` AS `sale_date`,`s`.`payment_due_date` AS `payment_due_date`,`s`.`status` AS `status`,`s`.`total_quantity_kg` AS `total_quantity_kg`,`s`.`gross_amount` AS `gross_amount`,`s`.`commission` AS `commission`,`s`.`transport_deduction` AS `transport_deduction`,`s`.`other_deductions` AS `other_deductions`,`s`.`total_deductions` AS `total_deductions`,`s`.`net_amount` AS `net_amount`,coalesce(`p`.`amount_received`,0) AS `amount_received`,(`s`.`net_amount` - coalesce(`p`.`amount_received`,0)) AS `outstanding_amount` from (`sale_totals` `s` left join (select `a`.`sale_id` AS `sale_id`,sum(`a`.`allocated_amount`) AS `amount_received` from (`payment_allocations` `a` join `payments` `p` on((`a`.`payment_id` = `p`.`payment_id`))) where ((`p`.`status` = 'posted') and (`p`.`direction` = 'received') and (`a`.`sale_id` is not null)) group by `a`.`sale_id`) `p` on((`s`.`sale_id` = `p`.`sale_id`))) where (`s`.`status` = 'posted') */;
/*!50001 SET character_set_client      = @saved_cs_client */;
/*!50001 SET character_set_results     = @saved_cs_results */;
/*!50001 SET collation_connection      = @saved_col_connection */;

--
-- Final view structure for view `sale_totals`
--

/*!50001 DROP VIEW IF EXISTS `sale_totals`*/;
/*!50001 SET @saved_cs_client          = @@character_set_client */;
/*!50001 SET @saved_cs_results         = @@character_set_results */;
/*!50001 SET @saved_col_connection     = @@collation_connection */;
/*!50001 SET character_set_client      = utf8mb4 */;
/*!50001 SET character_set_results     = utf8mb4 */;
/*!50001 SET collation_connection      = utf8mb4_0900_ai_ci */;
/*!50001 CREATE ALGORITHM=UNDEFINED */
/*!50013 SQL SECURITY INVOKER */
/*!50001 VIEW `sale_totals` AS select `s`.`sale_id` AS `sale_id`,`s`.`user_id` AS `user_id`,`s`.`farm_id` AS `farm_id`,`s`.`buyer_id` AS `buyer_id`,`s`.`invoice_number` AS `invoice_number`,`s`.`sale_date` AS `sale_date`,`s`.`payment_due_date` AS `payment_due_date`,`s`.`status` AS `status`,coalesce(`i`.`total_quantity_kg`,0) AS `total_quantity_kg`,coalesce(`i`.`gross_amount`,0) AS `gross_amount`,`s`.`commission` AS `commission`,`s`.`transport_deduction` AS `transport_deduction`,`s`.`other_deductions` AS `other_deductions`,((`s`.`commission` + `s`.`transport_deduction`) + `s`.`other_deductions`) AS `total_deductions`,(((coalesce(`i`.`gross_amount`,0) - `s`.`commission`) - `s`.`transport_deduction`) - `s`.`other_deductions`) AS `net_amount` from (`sales` `s` left join (select `sale_items`.`sale_id` AS `sale_id`,sum(`sale_items`.`quantity_kg`) AS `total_quantity_kg`,sum(`sale_items`.`gross_amount`) AS `gross_amount` from `sale_items` group by `sale_items`.`sale_id`) `i` on((`s`.`sale_id` = `i`.`sale_id`))) */;
/*!50001 SET character_set_client      = @saved_cs_client */;
/*!50001 SET character_set_results     = @saved_cs_results */;
/*!50001 SET collation_connection      = @saved_col_connection */;

--
-- Final view structure for view `task_deadlines`
--

/*!50001 DROP VIEW IF EXISTS `task_deadlines`*/;
/*!50001 SET @saved_cs_client          = @@character_set_client */;
/*!50001 SET @saved_cs_results         = @@character_set_results */;
/*!50001 SET @saved_col_connection     = @@collation_connection */;
/*!50001 SET character_set_client      = utf8mb4 */;
/*!50001 SET character_set_results     = utf8mb4 */;
/*!50001 SET collation_connection      = utf8mb4_0900_ai_ci */;
/*!50001 CREATE ALGORITHM=UNDEFINED */
/*!50013 SQL SECURITY INVOKER */
/*!50001 VIEW `task_deadlines` AS select `tasks`.`task_id` AS `task_id`,`tasks`.`task_uuid` AS `task_uuid`,`tasks`.`user_id` AS `user_id`,`tasks`.`farm_id` AS `farm_id`,`tasks`.`plot_id` AS `plot_id`,`tasks`.`season_id` AS `season_id`,`tasks`.`expense_id` AS `expense_id`,`tasks`.`sale_id` AS `sale_id`,`tasks`.`loan_id` AS `loan_id`,`tasks`.`lease_id` AS `lease_id`,`tasks`.`title` AS `title`,`tasks`.`description` AS `description`,`tasks`.`task_type` AS `task_type`,`tasks`.`priority` AS `priority`,`tasks`.`status` AS `status`,`tasks`.`due_date` AS `due_date`,`tasks`.`due_time` AS `due_time`,`tasks`.`reminder_at` AS `reminder_at`,`tasks`.`reminder_sent_at` AS `reminder_sent_at`,`tasks`.`recurrence` AS `recurrence`,`tasks`.`recurrence_interval` AS `recurrence_interval`,`tasks`.`recurrence_end_date` AS `recurrence_end_date`,`tasks`.`previous_task_id` AS `previous_task_id`,`tasks`.`completed_at` AS `completed_at`,`tasks`.`archived_at` AS `archived_at`,`tasks`.`notes` AS `notes`,`tasks`.`created_at` AS `created_at`,`tasks`.`updated_at` AS `updated_at`,(case when (`tasks`.`status` = 'completed') then 'completed' when (`tasks`.`status` = 'cancelled') then 'cancelled' when (`tasks`.`due_date` < curdate()) then 'overdue' when ((`tasks`.`due_date` = curdate()) and (`tasks`.`due_time` is not null) and (`tasks`.`due_time` < curtime())) then 'overdue' when (`tasks`.`due_date` = curdate()) then 'due_today' when (`tasks`.`due_date` <= (curdate() + interval 7 day)) then 'upcoming' else 'scheduled' end) AS `deadline_status` from `tasks` where (`tasks`.`archived_at` is null) */;
/*!50001 SET character_set_client      = @saved_cs_client */;
/*!50001 SET character_set_results     = @saved_cs_results */;
/*!50001 SET collation_connection      = @saved_col_connection */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-12-02 23:41:44
