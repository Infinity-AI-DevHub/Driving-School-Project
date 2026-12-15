export async function documentImage(file: File, maxEdge = 900) {
  const image = await createImageBitmap(file).catch(() => {
    throw new Error('Choose a supported image or take the photo again.');
  });
  try {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, maxEdge / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not prepare the image.');
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.82, 0.68, 0.54, 0.4, 0.28]) {
      const uri = canvas.toDataURL('image/jpeg', quality);
      if (uri.length <= 80_000) return uri.slice('data:image/jpeg;base64,'.length);
    }
    throw new Error('This image is too detailed to attach. Retake it with only the document in the frame.');
  } finally { image.close(); }
}

