const mongoose = require('mongoose');
//now for waiting purpose async fuction will be use
async function connectDB(){
    try{
        await mongoose.connect(process.env.MONGODB_URI);
        console.log("Connected to MongoDB");
    } 
    catch(error){
        console.error("Connection Failed!",error.message);
        process.exit(1); // Exit the process with an error code
    }
}
module.exports= connectDB; //so that we can use this function outside by require....
