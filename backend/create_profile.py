
from database import get_connection


def create_profile():

    connection = get_connection()
    cursor = connection.cursor(dictionary=True)

    try:

        cursor.execute("""
            SELECT user_id, full_name
            FROM users
            WHERE is_active = TRUE
        """)

        existing = cursor.fetchall()

        if existing:
            print("An active profile already exists.")

            for user in existing:
                print(
                    f"User ID: {user['user_id']} | "
                    f"Name: {user['full_name']}"
                )

            return

        print("\nOpenWeed Profile Setup\n")

        name = input("Full name: ").strip()

        if not name or len(name) > 150:
            print("Enter a valid full name.")
            return

        email = input(
            "Email (optional): "
        ).strip() or None

        phone = input(
            "Phone (optional): "
        ).strip() or None

        if email and len(email) > 255:
            print("Email is too long.")
            return

        if phone and len(phone) > 30:
            print("Phone number is too long.")
            return

        cursor.execute("""
            INSERT INTO users (
                full_name,
                email,
                phone
            )
            VALUES (%s, %s, %s)
        """, (name, email, phone))

        user_id = cursor.lastrowid

        cursor.execute("""
            INSERT INTO user_settings (user_id)
            VALUES (%s)
        """, (user_id,))

        connection.commit()

        print("\nProfile created successfully.")
        print("User ID:", user_id)
        print("Name:", name)
        print("Language: English")
        print("Currency: PKR")
        print("Weight unit: kg")

    except Exception:

        connection.rollback()

        print("Profile creation failed.")
        raise

    finally:

        cursor.close()
        connection.close()


if __name__ == "__main__":
    create_profile()
