import React, { Component } from 'react';
import { Button, notification } from 'antd';
import { getAllProducts } from '../util/APIUtils';
import LoadingIndicator from '../common/LoadingIndicator';
import './style.css';

export default class ProductCatalog extends Component {
    state = { products: [], isLoading: true, error: null };
    componentDidMount() { this.loadProducts(); }
    componentWillUnmount() { this.cancelled = true; }
    loadProducts = () => {
        this.setState({isLoading: true, error: null});
        getAllProducts().then(products => {
            if (!Array.isArray(products)) throw new Error('The products response is invalid.');
            if (!this.cancelled) this.setState({products, isLoading: false});
        }).catch(error => {
            if (!this.cancelled) this.setState({error: error.message || 'Unable to load products.', isLoading: false});
        });
    };
    add = product => {
        if (!this.props.currentUser) { this.props.history.push('/login'); return; }
        this.props.onAdd(product);
        notification.success({message: 'My Store', description: product.productName + ' added to cart.'});
    };
    render() {
        if (this.state.isLoading) return <LoadingIndicator />;
        if (this.state.error) return <div role="alert">{this.state.error} <Button onClick={this.loadProducts}>Retry</Button></div>;
        if (!this.state.products.length) return <p>No products are available yet.</p>;
        return <div className="wrapper"><div className="product-catalog">
            {this.state.products.map(product => <div className="card" key={product.productId}>
                <div className="card-content">
                    <h2 className="title product-title">{product.productName}</h2>
                    <p>{product.productDesc}</p><p>Available items: {product.productStock}</p>
                    <p>Price: {product.productPrice == null ? 'Unavailable' : product.productPrice}</p>
                    <Button type="primary" onClick={() => this.add(product)}>Add to Cart</Button>
                </div>
            </div>)}
        </div></div>;
    }
}
