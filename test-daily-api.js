#!/usr/bin/env node

// Test script for Daily.co API integration
// Using native fetch (available in Node.js 18+)

const BASE_URL = 'http://localhost:5000';

async function testDailyAPI() {
  console.log('🚀 Testing Daily.co API integration...\n');
  
  try {
    // Step 1: Create a test user
    console.log('1. Creating test user...');
    const signupResponse = await fetch(`${BASE_URL}/api/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        username: `dailytest${Date.now()}@example.com`,
        password: 'testpass123',
        companyId: 'Test Company',
        name: 'Daily Test'
      })
    });
    
    // Get cookies from response
    const cookies = signupResponse.headers.get('set-cookie');
    
    if (!signupResponse.ok) {
      const errorText = await signupResponse.text();
      console.error('❌ Signup failed:', errorText.substring(0, 200));
      return;
    }
    
    const signupData = await signupResponse.json();
    console.log('✅ Test user created:', signupData.username);
    console.log('   Session cookie:', cookies ? 'Present' : 'Missing');
    
    // Step 2: Test the Daily.co API key
    console.log('\n2. Testing Daily.co API key...');
    const testResponse = await fetch(`${BASE_URL}/api/rooms/test-api-key`, {
      method: 'GET',
      headers: {
        'Cookie': cookies || '',
        'Accept': 'application/json'
      }
    });
    
    if (!testResponse.ok) {
      const errorText = await testResponse.text();
      console.error('❌ Test API call failed:', testResponse.status, errorText.substring(0, 200));
      return;
    }
    
    const testData = await testResponse.json();
    console.log('✅ Daily.co API test result:');
    console.log('   Success:', testData.success);
    console.log('   Message:', testData.message);
    if (testData.keyInfo) {
      console.log('   Key info:', testData.keyInfo);
    }
    
    // Step 3: Get teams for the user
    console.log('\n3. Getting user teams...');
    const teamsResponse = await fetch(`${BASE_URL}/api/teams`, {
      method: 'GET',
      headers: {
        'Cookie': cookies || '',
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
        headers: {
          'Cookie': cookies || '',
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
        headers: {
          'Cookie': cookies || '',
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
        headers: {
          'Cookie': cookies || '',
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
    console.error('   Stack:', error.stack);
  }
}

// Run the test
testDailyAPI();