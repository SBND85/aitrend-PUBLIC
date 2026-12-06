export default {
  fetch() {
    return new Response("This example worker is a placeholder. Run the reader with Node: npm start\n", {
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  },
};
