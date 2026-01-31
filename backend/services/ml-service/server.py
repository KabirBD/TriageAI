"""Server entry point."""
import uvicorn
import sys
import os
from dotenv import load_dotenv

if __name__ == "__main__":
    # Add current directory to Python path for imports
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

    # Load environment variables from .env if present
    load_dotenv()
    
    # Create and run app
    from app import create_app
    
    app = create_app()
    
    # Get port from environment or use default
    port = int(os.getenv("PORT", 8000))
    host = os.getenv("HOST", "0.0.0.0")  # Allow LAN access by default
    
    print(f"Starting Triage MVP API (Modular) on {host}:{port}")
    uvicorn.run(
        app, 
        host=host, 
        port=port, 
        reload=False,
        log_level="debug",
        access_log=True
    )
