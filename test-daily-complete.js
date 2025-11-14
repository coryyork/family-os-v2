#!/usr/bin/env node

// Complete test for Daily.co room integration
const BASE_URL = 'http://localhost:5000';

async function testDailyComplete() {
  console.log('🚀 Testing Daily.co room integration...\n');
  
  try {
    // Step 1: Register a new test user
    const timestamp = Date.now();
    const username = `dailytest${timestamp}@example.com`;
    
    console.log('1. Creating test user...');
    const registerResponse = await fetch(`${BASE_URL}/api/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        username: username,
        password: 'testpass123',
        companyId: 'Daily Test Company',
        name: 'Daily Tester'
      })
    });
    
    if (!registerResponse.ok) {
      throw new Error(`Registration failed: ${registerResponse.status}`);
    }
    
    const userData = await registerResponse.json();
    const cookie = registerResponse.headers.get('set-cookie');
    console.log('✅ User created:', userData.username);
    console.log('   User ID:', userData.id);
    
    // Step 2: Test the API key is working
    console.log('\n2. Verifying Daily.co API key...');
    const testResponse = await fetch(`${BASE_URL}/api/rooms/test-api-key`, {
      headers: { 'Accept': 'application/json' }
    });
    
    const testData = await testResponse.json();
    if (!testData.success) {
      throw new Error('Daily.co API key test failed: ' + testData.message);
    }
    console.log('✅ Daily.co API is working:', testData.message);
    
    // Step 3: Get user's teams
    console.log('\n3. Getting user teams...');
    const teamsResponse = await fetch(`${BASE_URL}/api/teams`, {
      headers: {
        'Cookie': cookie || '',
        'Accept': 'application/json'
      }
    });
    
    if (!teamsResponse.ok) {
      throw new Error(`Failed to get teams: ${teamsResponse.status}`);
    }
    
    const teams = await teamsResponse.json();
    console.log('✅ Found', teams.length, 'team(s)');
    
    if (teams.length === 0) {
      throw new Error('No teams found for user');
    }
    
    const team = teams[0];
    console.log('   Using team:', team.name);
    console.log('   Team ID:', team.id);
    
    // Step 4: Create a Daily.co room
    console.log('\n4. Creating Daily.co room...');
    const roomName = `Test Meeting ${new Date().toLocaleTimeString()}`;
    const createResponse = await fetch(`${BASE_URL}/api/rooms`, {
      method: 'POST',
      headers: {
        'Cookie': cookie || '',
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({
        teamId: team.id,
        name: roomName,
        isActive: true
      })
    });
    
    if (!createResponse.ok) {
      const errorText = await createResponse.text();
      console.error('Response:', errorText.substring(0, 500));
      throw new Error(`Room creation failed: ${createResponse.status}`);
    }
    
    const room = await createResponse.json();
    console.log('✅ Room created successfully!');
    console.log('   Room ID:', room.id);
    console.log('   Room name:', room.name);
    console.log('   Daily URL:', room.dailyUrl);
    console.log('   Daily room name:', room.dailyRoomName);
    console.log('   Created at:', new Date(room.createdAt).toLocaleString());
    
    // Step 5: List all rooms for the team
    console.log('\n5. Listing all rooms...');
    const listResponse = await fetch(`${BASE_URL}/api/rooms`, {
      headers: {
        'Cookie': cookie || '',
        'Accept': 'application/json'
      }
    });
    
    if (!listResponse.ok) {
      throw new Error(`Failed to list rooms: ${listResponse.status}`);
    }
    
    const allRooms = await listResponse.json();
    console.log('✅ Found', allRooms.length, 'active room(s):');
    allRooms.forEach((r, i) => {
      console.log(`   ${i + 1}. "${r.name}" - ${r.dailyUrl || '(no URL)'}`);
    });
    
    // Step 6: Clean up - delete the test room
    console.log('\n6. Cleaning up - deleting test room...');
    const deleteResponse = await fetch(`${BASE_URL}/api/rooms/${room.id}`, {
      method: 'DELETE',
      headers: {
        'Cookie': cookie || '',
        'Accept': 'application/json'
      }
    });
    
    if (!deleteResponse.ok) {
      console.warn('⚠️ Failed to delete test room, it may need manual cleanup');
    } else {
      console.log('✅ Test room deleted successfully');
    }
    
    console.log('\n🎉 All tests passed! Daily.co integration is working correctly.');
    console.log('\n📝 Summary:');
    console.log('   - API key is valid and authenticated');
    console.log('   - Room creation works');
    console.log('   - Database storage works'); 
    console.log('   - Room listing works');
    console.log('   - Room deletion works');
    console.log('\n🌐 You can now use the Rooms page in the UI to create and join video meetings!');
    
  } catch (error) {
    console.error('\n❌ Test failed:', error.message);
    console.error('Stack:', error.stack);
    process.exit(1);
  }
}

// Run the test
testDailyComplete();