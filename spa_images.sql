-- phpMyAdmin SQL Dump
-- version 5.2.3
-- https://www.phpmyadmin.net/
--
-- Host: localhost
-- Creato il: Feb 13, 2026 alle 19:20
-- Versione del server: 9.5.0
-- Versione PHP: 8.4.14

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `spa_images`
--

-- --------------------------------------------------------

--
-- Struttura della tabella `images`
--

CREATE TABLE `images` (
  `id` int NOT NULL,
  `image_url` varchar(256) DEFAULT NULL,
  `description` text,
  `rating` int DEFAULT NULL,
  `sort_order` int DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

--
-- Dump dei dati per la tabella `images`
--

INSERT INTO `images` (`id`, `image_url`, `description`, `rating`, `sort_order`) VALUES
(1, 'https://cataas.com/cat/duHJx11eEiHtbtaA?position=center', 'nero', 1, 1),
(2, 'https://cataas.com/cat/Kj56MPN1YgVjwkDE?position=center', 'Gatto programmatore', 5, 10),
(3, 'https://cataas.com/cat/Fz9BGWTCI2QgFetU?position=center', 'addormentato', 4, 0),
(5, 'https://cataas.com/cat/SvT0Wio0FrSZ6HOY?position=center', 'pasticcino', 5, 9),
(6, 'https://cataas.com/cat/Lk3rS8eYHQIxnxMf?position=center', 'sbam', 5, 8),
(7, 'https://cataas.com/cat/er7AlLHvOkhYjiUX?position=center', 'mareeeeee', 4, 5),
(8, 'https://cataas.com/cat/Ji7g3NZQ0a69ykWB?position=center', 'pazzo furioso', 1, 2),
(9, 'https://cataas.com/cat/qhtOdOkb1jqlUEAb?position=center', 'persiano', 4, 6),
(10, 'https://cataas.com/cat/1JcOo3LnevDdZlcq?position=center', 'Garfieldd', 4, 7),
(11, 'https://cataas.com/cat/oH2qUIBNPqW0F0rF?position=center', 'mimimimimimimimiimim', 2, 3),
(16, 'https://cataas.com/cat/iGw6OApOjmJmDeoI?position=center', 'piccino', 3, 4);

--
-- Indici per le tabelle scaricate
--

--
-- Indici per le tabelle `images`
--
ALTER TABLE `images`
  ADD PRIMARY KEY (`id`);

--
-- AUTO_INCREMENT per le tabelle scaricate
--

--
-- AUTO_INCREMENT per la tabella `images`
--
ALTER TABLE `images`
  MODIFY `id` int NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=18;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
