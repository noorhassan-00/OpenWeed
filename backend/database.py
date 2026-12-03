
import mysql.connector

from config import DB_CONFIG


def get_connection():
    return mysql.connector.connect(**DB_CONFIG)


def test_connection():
    connection = None
    cursor = None

    try:
        connection = get_connection()
        cursor = connection.cursor(dictionary=True)

        cursor.execute("""
            SELECT
                DATABASE() AS database_name,
                VERSION() AS mysql_version
        """)

        result = cursor.fetchone()

        print("Database connection successful.")
        print("Database:", result["database_name"])
        print("MySQL version:", result["mysql_version"])

        cursor.execute("SELECT COUNT(*) AS total FROM crops")
        print("Available crops:", cursor.fetchone()["total"])

    except mysql.connector.Error as error:
        print("Database connection failed.")
        print("MySQL error code:", error.errno)
        raise SystemExit(1)

    finally:
        if cursor is not None:
            cursor.close()

        if connection is not None:
            connection.close()


if __name__ == "__main__":
    test_connection()
