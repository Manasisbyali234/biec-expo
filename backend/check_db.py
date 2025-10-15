import os
from pymongo import MongoClient
from bson import ObjectId

client = MongoClient(os.getenv('MONGODB_URI', 'mongodb://localhost:27017/imtma_flooring'))
db = client.get_default_database()

# Check all floorplans
print('All Floorplans:')
for fp in db.floorplans.find():
    print(f'  ID: {fp.get("_id")}, Name: {fp.get("name")}, hall_id: {fp.get("hall_id")}, status: {fp.get("status")}')

# Check all floorplans with hall_id
print('\nFloorplans with hall_id:')
for fp in db.floorplans.find({'hall_id': {'$exists': True}}):
    print(f'  ID: {fp.get("_id")}, Name: {fp.get("name")}, hall_id: {fp.get("hall_id")}')

# Check halls
print('\nHalls:')
halls = list(db.halls.find())
if not halls:
    print('  No halls found in database')
else:
    for hall in halls:
        print(f'  ID: {hall.get("_id")}, Name: {hall.get("name")}, floorplan_ids: {hall.get("floorplan_ids", [])}')

# Check if hall-6 exists
print('\nChecking for hall with ID hall-6:')
hall_6 = db.halls.find_one({'_id': 'hall-6'})
if hall_6:
    print(f'  Found hall-6: {hall_6}')
else:
    print('  hall-6 not found')

# Check all hall IDs
print('\nAll hall IDs:')
for hall in db.halls.find():
    print(f'  {hall.get("_id")}')