const API_KEY = process.env.DAILY_API_Key?.replace(/[\r\n\t\s]/g, '').trim();
console.log('Testing Daily.co room creation...');
console.log('API Key available:', !!API_KEY);
console.log('API Key length:', API_KEY?.length || 0);

async function testCreateRoom() {
  if (!API_KEY) {
    console.error('❌ No API key found');
    return;
  }

  const roomName = `test-room-${Date.now()}`;
  console.log(`\nCreating room: ${roomName}`);
  
  try {
    const response = await fetch('https://api.daily.co/v1/rooms', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        name: roomName,
        privacy: 'public',
        properties: {
          enable_chat: true,
          enable_screenshare: true,
          enable_recording: false
        }
      })
    });

    console.log('Response status:', response.status);
    const data = await response.json();
    
    if (response.ok) {
      console.log('✅ Room created successfully!');
      console.log('Room URL:', data.url);
      
      // Delete the test room
      console.log('\nDeleting test room...');
      const deleteResponse = await fetch(`https://api.daily.co/v1/rooms/${roomName}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${API_KEY}`
        }
      });
      
      if (deleteResponse.ok) {
        console.log('✅ Test room deleted');
      }
    } else {
      console.error('❌ Failed to create room:', data);
      if (response.status === 401) {
        console.error('   This is an authentication error - API key is invalid');
      }
    }
  } catch (error) {
    console.error('❌ Error:', error.message);
  }
}

testCreateRoom();
