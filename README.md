# PayShield

AI-powered payment fraud detection and intelligence for Jira.

PayShield helps fraud teams detect suspicious payments, understand the reasons, and manage investigations in Jira.

Built with Atlassian Forge for Atlassian Codegeist 2026 (Apps for Specialized Industries: Finance).

## What it does

- Loads transaction data from a CSV file or built-in sample data
- Scores every transaction for fraud risk using explainable rules
- Classifies transactions as Low, Medium or High risk
- Shows exactly which rules triggered each alert
- Creates Jira issues for high-risk transactions
- Tracks investigation status through Jira

## Project structure

- manifest.yml: Forge app configuration
- src/: Forge backend and UI code
- sample-data/: synthetic transaction data for demos
- docs/: data structure and design notes

## Setup

Installation and configuration instructions will be added here before submission.

## Data

All data used is synthetic. No real customer or card details are included.