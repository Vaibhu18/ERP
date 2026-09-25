import mongoose from "mongoose";
import Employee from "./src/models/employee.model.js";
import User from "./src/models/user.model.js";
import ENV from "./src/config/env.js";
import { GENDERS, LANGUAGES, QUALIFICATIONS } from "./src/validations/constants.js";

const FIRST_NAMES_MALE = [
    "Aarav", "Amit", "Anand", "Anil", "Ashok", "Deepak", "Ganesh", "Kiran",
    "Mahesh", "Manoj", "Nilesh", "Pankaj", "Pradeep", "Pravin", "Rahul",
    "Rajesh", "Rakesh", "Ramesh", "Sachin", "Sagar", "Sandip", "Santosh",
    "Satish", "Shrikant", "Siddharth", "Sunil", "Suresh", "Swapnil", "Umesh",
    "Vaibhav", "Vikas", "Vinay", "Vishal", "Vivek", "Yogesh"
];

const FIRST_NAMES_FEMALE = [
    "Ankita", "Deepali", "Kavita", "Madhuri", "Manisha", "Meena", "Neha",
    "Pooja", "Pranali", "Priya", "Rani", "Rekha", "Rupali", "Sangita",
    "Savita", "Seema", "Shital", "Sneha", "Sonali", "Sunita", "Swati", "Vidya"
];

const LAST_NAMES = [
    "Bhosale", "Chavan", "Deshmukh", "Gaikwad", "Jadhav", "Kadam", "Kale",
    "Kamat", "Khandekar", "Kulkarni", "Mane", "More", "Patil", "Pawar",
    "Raut", "Salunkhe", "Sawant", "Shah", "Shinde", "Tambe", "Thakur"
];

const CITIES = [
    "Kolhapur", "Pune", "Satara", "Sangli", "Solapur", "Nashik", "Aurangabad",
    "Nagpur", "Thane", "Navi Mumbai", "Ratnagiri", "Ahmednagar"
];

function getRandomItem(array) {
    return array[Math.floor(Math.random() * array.length)];
}

function getRandomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

async function seedEmployees() {
    try {
        console.log("Connecting to MongoDB:", ENV.MONGO_URI);
        await mongoose.connect(ENV.MONGO_URI);
        console.log("MongoDB Connected successfully.");

        // Find an admin/creator user
        let user = await User.findOne({ isDelete: false });
        if (!user) {
            user = await User.findOne();
        }

        if (!user) {
            console.error("No user found in the database to assign createdBy. Please register at least one user first.");
            process.exit(1);
        }

        const createdBy = user._id;
        console.log(`Using createdBy user: ${user.name || user.email} (${createdBy})`);

        // Find existing counts to avoid unique index collisions
        const existingCount = await Employee.countDocuments();
        console.log(`Current existing employee count: ${existingCount}`);

        const startingOffset = Date.now() % 100000;
        const employeesToInsert = [];

        for (let i = 1; i <= 50; i++) {
            const index = startingOffset + i;
            const isFemale = i % 3 === 0;
            const firstName = isFemale ? getRandomItem(FIRST_NAMES_FEMALE) : getRandomItem(FIRST_NAMES_MALE);
            const lastName = getRandomItem(LAST_NAMES);
            const fullName = `${firstName} ${lastName}`;
            const gender = isFemale ? "Female" : "Male";

            const city = getRandomItem(CITIES);
            const contactAddress = `Flat ${getRandomInt(101, 909)}, ${getRandomItem(["Shree Niwas", "Sai Park", "Shivaji Nagar", "Laxmi Complex"])}, ${city}, Maharashtra`;
            const permanentAddress = `At Post ${getRandomItem(["Karad", "Shirol", "Hatkangale", "Kagal", "Bavda", "Ajra"])}, ${city}, Maharashtra`;

            // Unique 10-digit mobile starting with 98 or 97
            const mobilePrefix = 9800000000 + (index % 19999999);
            const contact = String(mobilePrefix).padStart(10, "0").slice(0, 10);

            // Unique 12-digit Aadhaar
            const adharPrefix = 500000000000 + index;
            const adharNo = String(adharPrefix).slice(0, 12);

            // Unique PAN: 5 uppercase letters + 4 digits + 1 uppercase letter
            const panLetters = ["ABCDE", "BCDEF", "CDEFG", "DEFGH", "EFGHI"][i % 5];
            const panDigits = String(1000 + (i % 9000)).padStart(4, "0");
            const panNo = `${panLetters}${panDigits}Z`;

            const qualification = getRandomItem(QUALIFICATIONS);
            const language = getRandomItem(["Marathi", "Hindi", "English"]);
            const perDay = getRandomInt(400, 1200);
            const advancedAmount = i % 4 === 0 ? getRandomInt(500, 3000) : 0;

            employeesToInsert.push({
                name: fullName,
                contact,
                adharNo,
                panNo,
                gender,
                qualification,
                nationality: "Indian",
                language,
                perDay,
                advancedAmount,
                contactAddress,
                permanentAddress,
                isActive: true,
                isDelete: false,
                createdBy,
            });
        }

        console.log(`Generated ${employeesToInsert.length} employee records. Inserting into database...`);

        const inserted = await Employee.insertMany(employeesToInsert);
        console.log(`Successfully inserted ${inserted.length} employees into database!`);

        const newTotal = await Employee.countDocuments({ isDelete: false });
        console.log(`New total active employees in database: ${newTotal}`);

        await mongoose.disconnect();
        console.log("MongoDB disconnected. Done!");
        process.exit(0);
    } catch (error) {
        console.error("Seed script failed:", error);
        process.exit(1);
    }
}

seedEmployees();
