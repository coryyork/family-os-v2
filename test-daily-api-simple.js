#!/usr/bin/env node

// Simple test for Daily.co API integration  
// This version uses login instead of signup to avoid issues

const BASE_URL = 'http://localhost:5000';

async function testDailyAPI() {
  console.log('🚀 Testing Daily.co API integration...\n');
  
  try {
    // Step 1: Login with an existing user (we'll use the one we just created)
    console.log('1. Logging in with existing user...');
    const loginResponse = await fetch(`${BASE_URL}/api/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        username: 'sarah@theyorks.ca',  // Using the first user from the database
        password: 'password'  // Default test password
      })
    });
    
    if (!loginResponse.ok) {
      const errorText = await loginResponse.text();
      console.error('❌ Login failed:', loginResponse.status);
      console.error('   Response:', errorText.substring(0, 500));
      console.log('\nTrying to create and login a new user instead...');
      
      // Try to register and login a new user
      const timestamp = Date.now();
      const registerResponse = await fetch(`${BASE_URL}/api/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: `dailytest${timestamp}@example.com`,
          password: 'testpass123',
          companyId: 'Test Company',
          name: 'Daily Test'
        })
      });
      
      if (!registerResponse.ok) {
        console.error('❌ Registration also failed');
        return;
      }
      
      const userData = await registerResponse.json();
      console.log('✅ New user created:', userData.username);
      
      // Now test with the session from registration
      const cookie = registerResponse.headers.get('set-cookie');
      return testWithCookie(cookie);
    }
    
    const loginData = await loginResponse.json();
    const cookie = loginResponse.headers.get('set-cookie');
    console.log('✅ Logged in as:', loginData.username);
    console.log('   Cookie present:', !!cookie);
    
    return testWithCookie(cookie);
    
  } catch (error) {
    console.error('\n❌ Test failed with error:', error.message);
  }
}

async function testWithCookie(cookie) {
  try {
    // Step 2: Test the Daily.co API key
    console.log('\n2. Testing Daily.co API key...');
    const testResponse = await fetch(`${BASE_URL}/api/rooms/test-api-key`, {
      method: 'GET',
      headers: cookie ? {
        'Cookie': cookie,
        'Accept': 'application/json'
      } : {
        'Accept': 'application/json'
      }
    });
    
    if (!testResponse.ok) {
      const errorText = await testResponse.text();
      console.error('❌ Test API call failed:', testResponse.status);
      console.error('   Response:', errorText.substring(0, 200));
      
      // Try without authentication to see if it's a cookie issue or API key issue
      console.log('\nDiagnostic: Checking if this is an auth issue...');
      console.log('   Cookie being sent:', cookie ? 'Yes' : 'No');
      return;
    }
    
    const testData = await testResponse.json();
    console.log('✅ Daily.co API test result:');
    console.log('   Success:', testData.success);
    console.log('   Message:', testData.message);
    if (testData.keyInfo) {
      console.log('   Key info:', testData.keyInfo);
    }
    
    // If the API key test failed, no point continuing
    if (!testData.success) {
      console.log('\n⚠️ Daily.co API key test failed. Please check your DAILY_API_KEY in Replit Secrets.');
      return;
    }
    
    // Step 3: Get teams for the user
    console.log('\n3. Getting user teams...');
    const teamsResponse = await fetch(`${BASE_URL}/api/teams`, {
      method: 'GET',
      headers: cookie ? {
        'Cookie': cookie,
        'Accept': 'application/json'
      } : {
        'Accept': 'application/json'
      }
    });
    
    if (!teamsResponse.ok) {
      console.error('❌ Failed to get teams');
      return;
    }
    
    const teams = await teamsResponse.json();
    console.log('✅ Found', teams.length, 'teams');
    
    if (teams.length > 0) {
      const teamId = teams[0].id;
      console.log('   Using team:', teams[0].name, '(ID:', teamId, ')');
      
      // Step 4: Create a Daily.co room
      console.log('\n4. Creating a Daily.co room...');
      const roomResponse = await fetch(`${BASE_URL}/api/rooms`, {
        method: 'POST',
        headers: cookie ? {
          'Cookie': cookie,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        } : {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({
          teamId: teamId,
          name: `Test Room ${Date.now()}`,
          isActive: true
        })
      });
      
      if (!roomResponse.ok) {
        const errorText = await roomResponse.text();
        console.error('❌ Room creation failed:', roomResponse.status);
        console.error('   Error:', errorText.substring(0, 500));
        return;
      }
      
      const room = await roomResponse.json();
      console.log('✅ Room created successfully!');
      console.log('   Room ID:', room.id);
      console.log('   Room name:', room.name);
      console.log('   Daily URL:', room.dailyUrl);
      console.log('   Daily room name:', room.dailyRoomName);
      
      // Step 5: List all rooms
      console.log('\n5. Listing all rooms...');
      const listResponse = await fetch(`${BASE_URL}/api/rooms`, {
        method: 'GET',
        headers: cookie ? {
          'Cookie': cookie,
          'Accept': 'application/json'
        } : {
          'Accept': 'application/json'
        }
      });
      
      if (!listResponse.ok) {
        console.error('❌ Failed to list rooms');
        return;
      }
      
      const rooms = await listResponse.json();
      console.log('✅ Found', rooms.length, 'room(s) total');
      rooms.forEach((r, i) => {
        console.log(`   ${i + 1}. ${r.name} (${r.isActive ? 'Active' : 'Inactive'})`);
      });
      
      // Step 6: Delete the test room  
      console.log('\n6. Cleaning up - deleting test room...');
      const deleteResponse = await fetch(`${BASE_URL}/api/rooms/${room.id}`, {
        method: 'DELETE',
        headers: cookie ? {
          'Cookie': cookie,
          'Accept': 'application/json'
        } : {
          'Accept': 'application/json'
        }
      });
      
      if (!deleteResponse.ok) {
        console.error('❌ Failed to delete room');
        return;
      }
      
      console.log('✅ Test room deleted successfully');
      
      console.log('\n🎉 All tests passed! Daily.co integration is working correctly.');
    } else {
      console.log('⚠️ No teams found for user, skipping room creation test');
    }
    
  } catch (error) {
    console.error('\n❌ Test failed with error:', error.message);
  }
}

// Run the test
testDailyAPI();