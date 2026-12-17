from dotenv import dotenv_values
from hindsight_client import Hindsight

config = dotenv_values(".env")

client = Hindsight(
    base_url=config["HINDSIGHT_BASE_URL"],
    api_key=config["HINDSIGHT_API_KEY"]
)

bank_id = config["HINDSIGHT_BANK_ID"]

try:
    print("Connecting EXPIRY to Hindsight...")

    results = client.recall(
        bank_id=bank_id,
        query="Which payment API version does the backend depend on?"
    )

    print("\nRetrieved memories:")

    for memory in results.results:
        print("-", memory.text)

finally:
    client.close()
    print("\nConnection closed successfully.")
