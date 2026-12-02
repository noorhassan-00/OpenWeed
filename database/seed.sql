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
-- Dumping data for table `crops`
--

/*!40000 ALTER TABLE `crops` DISABLE KEYS */;
INSERT INTO `crops` VALUES (1,'Cotton','Gossypium',1,'2026-12-02 17:25:11'),(2,'Wheat','Triticum aestivum',1,'2026-12-02 17:25:11'),(3,'Rice','Oryza sativa',1,'2026-12-02 17:25:11'),(4,'Maize','Zea mays',1,'2026-12-02 17:25:11'),(5,'Sugarcane','Saccharum officinarum',1,'2026-12-02 17:25:11'),(6,'Potato','Solanum tuberosum',1,'2026-12-02 17:25:11'),(7,'Tomato','Solanum lycopersicum',1,'2026-12-02 17:25:11'),(8,'Onion','Allium cepa',1,'2026-12-02 17:25:11'),(9,'Mustard','Brassica juncea',1,'2026-12-02 17:25:11'),(10,'Sunflower','Helianthus annuus',1,'2026-12-02 17:25:11');
/*!40000 ALTER TABLE `crops` ENABLE KEYS */;

--
-- Dumping data for table `expense_categories`
--

/*!40000 ALTER TABLE `expense_categories` DISABLE KEYS */;
INSERT INTO `expense_categories` VALUES (1,'Land Preparation',NULL,1,'2026-12-02 17:40:08'),(2,'Seeds',NULL,1,'2026-12-02 17:40:08'),(3,'Fertilizers',NULL,1,'2026-12-02 17:40:08'),(4,'Irrigation',NULL,1,'2026-12-02 17:40:08'),(5,'Crop Protection',NULL,1,'2026-12-02 17:40:08'),(6,'Labour',NULL,1,'2026-12-02 17:40:08'),(7,'Land Rent and Taxes',NULL,1,'2026-12-02 17:40:08'),(8,'Harvesting',NULL,1,'2026-12-02 17:40:08'),(9,'Transport and Storage',NULL,1,'2026-12-02 17:40:08'),(10,'Equipment and Machinery',NULL,1,'2026-12-02 17:40:08'),(11,'Financing Costs',NULL,1,'2026-12-02 17:40:08'),(12,'Other Expenses',NULL,1,'2026-12-02 17:40:08');
/*!40000 ALTER TABLE `expense_categories` ENABLE KEYS */;

--
-- Dumping data for table `expense_items`
--

/*!40000 ALTER TABLE `expense_items` DISABLE KEYS */;
INSERT INTO `expense_items` VALUES (1,1,'Tractor Rent','hour',1),(2,1,'Plowing','acre',1),(3,1,'Land Leveling','acre',1),(4,1,'Rotavator','acre',1),(5,1,'Planking','acre',1),(6,1,'Diesel','litre',1),(7,2,'Cotton Seeds','kg',1),(8,2,'Wheat Seeds','kg',1),(9,2,'Rice Seeds','kg',1),(10,2,'Maize Seeds','kg',1),(11,2,'Sugarcane Setts','kg',1),(12,2,'Vegetable Seeds','packet',1),(13,3,'Urea','bag',1),(14,3,'DAP','bag',1),(15,3,'SOP','bag',1),(16,3,'MOP','bag',1),(17,3,'NPK','bag',1),(18,3,'Zinc','kg',1),(19,3,'Boron','kg',1),(20,3,'Organic Manure','kg',1),(21,4,'Irrigation Water Charges','acre',1),(22,4,'Canal Water','acre',1),(23,4,'Tube Well Rent','hour',1),(24,4,'Electricity','kWh',1),(25,4,'Diesel','litre',1),(26,4,'Water Purchase','hour',1),(27,4,'Tube Well Maintenance','service',1),(28,5,'Herbicide','litre',1),(29,5,'Pesticide','litre',1),(30,5,'Insecticide','litre',1),(31,5,'Fungicide','kg',1),(32,5,'Weed Treatment','service',1),(33,5,'Spraying Service','acre',1),(34,6,'Daily Labour','person-day',1),(35,6,'Sowing Labour','acre',1),(36,6,'Weeding Labour','person-day',1),(37,6,'Irrigation Labour','person-day',1),(38,6,'Permanent Worker','month',1),(39,7,'Land Lease','acre',1),(40,7,'Agricultural Tax','payment',1),(41,7,'Agricultural Cess','payment',1),(42,8,'Cotton Picking','kg',1),(43,8,'Harvesting Labour','person-day',1),(44,8,'Combine Harvester','acre',1),(45,8,'Threshing','acre',1),(46,9,'Packaging Bags','bag',1),(47,9,'Transport','trip',1),(48,9,'Loading','kg',1),(49,9,'Unloading','kg',1),(50,9,'Warehouse Rent','month',1),(51,9,'Market Charges','payment',1),(52,9,'Ginning Charges','kg',1),(53,9,'Sugar Mill Charges','payment',1),(54,10,'Equipment Purchase','item',1),(55,10,'Equipment Rent','day',1),(56,10,'Repair','service',1),(57,10,'Maintenance','service',1),(58,10,'Spare Parts','item',1),(59,11,'Loan Interest','payment',1),(60,11,'Bank Charges','payment',1),(61,12,'Miscellaneous','item',1),(62,12,'Custom Expense','item',1);
/*!40000 ALTER TABLE `expense_items` ENABLE KEYS */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-12-02 23:43:20
