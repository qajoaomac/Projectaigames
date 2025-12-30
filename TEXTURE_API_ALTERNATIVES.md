# Texture Generation API Alternatives

Since Stable Horde has restrictions for anonymous users, here are alternative APIs you can use for texture generation:

## 1. **Pollinations AI** (Recommended - Free, No API Key)
- **URL**: `https://image.pollinations.ai/prompt/{prompt}`
- **Pros**: 
  - Completely free, no API key needed
  - Simple GET request
  - Good quality images
  - No rate limits (reasonable use)
- **Cons**: 
  - Public endpoint (no authentication)
  - May have slower response times
- **Example**:
  ```javascript
  const textureUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=512&height=512`
  ```

## 2. **Hugging Face Inference API** (Free Tier Available)
- **URL**: `https://api-inference.huggingface.co/models/{model_id}`
- **Models**: 
  - `stabilityai/stable-diffusion-2-1`
  - `runwayml/stable-diffusion-v1-5`
  - `CompVis/stable-diffusion-v1-4`
- **Pros**:
  - Free tier with generous limits
  - High quality models
  - Good documentation
- **Cons**:
  - Requires API key (free to get)
  - Rate limits on free tier
- **Setup**: Get free API key at https://huggingface.co/settings/tokens
- **Example**:
  ```javascript
  const response = await axios.post(
    'https://api-inference.huggingface.co/models/stabilityai/stable-diffusion-2-1',
    { inputs: prompt },
    { headers: { Authorization: `Bearer ${HF_API_KEY}` } }
  );
  ```

## 3. **Replicate API** (Free Tier Available)
- **URL**: `https://api.replicate.com/v1/predictions`
- **Pros**:
  - Free tier available
  - Many models available
  - Good quality
- **Cons**:
  - Requires API key
  - Free tier has limits
- **Setup**: Get API key at https://replicate.com/account/api-tokens
- **Example**:
  ```javascript
  const response = await axios.post(
    'https://api.replicate.com/v1/predictions',
    {
      version: "model-version-id",
      input: { prompt: prompt }
    },
    { headers: { Authorization: `Token ${REPLICATE_API_KEY}` } }
  );
  ```

## 4. **Stable Diffusion WebUI API** (Self-hosted or Public Instances)
- **URL**: Varies by instance
- **Pros**:
  - Free if self-hosted
  - Full control
  - Many public instances available
- **Cons**:
  - Requires finding/self-hosting instance
  - Public instances may be unreliable
- **Example Public Instances**:
  - Check https://rentry.org/sdmodels for public instances
  - Or self-host using https://github.com/AUTOMATIC1111/stable-diffusion-webui

## 5. **Leonardo.Ai API** (Free Tier Available)
- **URL**: `https://cloud.leonardo.ai/api/rest/v1/generations`
- **Pros**:
  - Good free tier
  - High quality
  - Good for game assets
- **Cons**:
  - Requires API key
  - Free tier has limits
- **Setup**: Get API key at https://app.leonardo.ai/settings

## 6. **Stability AI API** (Paid, but has free trial)
- **URL**: `https://api.stability.ai/v1/generation/stable-diffusion-xl-1024-v1-0/text-to-image`
- **Pros**:
  - Very high quality
  - Official Stable Diffusion API
  - Good documentation
- **Cons**:
  - Paid service (but has free credits)
- **Setup**: Get API key at https://platform.stability.ai/

## Implementation Recommendation

For your use case, I recommend **Pollinations AI** because:
1. ✅ No API key required
2. ✅ Completely free
3. ✅ Simple to implement
4. ✅ Good enough quality for game textures

Here's how to implement it:

```javascript
async function generateTextureWithPollinations(prompt, objectType = 'generic') {
  try {
    // Pollinations AI - simple GET request
    const encodedPrompt = encodeURIComponent(prompt);
    const textureUrl = `https://image.pollinations.ai/prompt/${encodedPrompt}?width=512&height=512&model=flux&nologo=true`;
    
    // Verify the image exists by checking if URL is accessible
    const checkResponse = await axios.head(textureUrl, { timeout: 5000 });
    
    if (checkResponse.status === 200) {
      return textureUrl;
    }
    
    throw new Error('Failed to generate texture');
  } catch (error) {
    console.error('Pollinations API error:', error.message);
    throw error;
  }
}
```

## Quick Comparison

| API | Free? | API Key? | Quality | Speed | Best For |
|-----|-------|----------|---------|-------|----------|
| Pollinations | ✅ Yes | ❌ No | ⭐⭐⭐ | Fast | Quick implementation |
| Hugging Face | ✅ Yes | ✅ Yes | ⭐⭐⭐⭐ | Medium | Quality + Free |
| Replicate | ✅ Yes | ✅ Yes | ⭐⭐⭐⭐ | Fast | Production use |
| Leonardo.Ai | ✅ Yes | ✅ Yes | ⭐⭐⭐⭐⭐ | Fast | Game assets |
| Stability AI | 💰 Paid | ✅ Yes | ⭐⭐⭐⭐⭐ | Fast | Professional |

## Next Steps

1. **Try Pollinations first** - Easiest to implement, no setup needed
2. **If you need better quality** - Get a free Hugging Face API key
3. **For production** - Consider Replicate or Leonardo.Ai

Would you like me to implement one of these alternatives in your code?

